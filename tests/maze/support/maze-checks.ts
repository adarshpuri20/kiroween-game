// Independent oracles for maze-core tests. They work only on the output Maze
// (and raw OSM ways) and deliberately share no code with the production graph
// modules, so a bug in the generator cannot hide in the checker.
import type { Maze, OsmWay } from "../../../maze/types";

const EARTH_RADIUS_M = 6371008.8;

/** Metres to integer millimetres. */
export function mm(metres: number): number {
  return Math.round(metres * 1000);
}

// ---------------------------------------------------------------- haversine

/** Great-circle distance in metres between two lat/lon points (degrees). */
export function haversineMetres(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const rad = Math.PI / 180;
  const dLat = (lat2 - lat1) * rad;
  const dLon = (lon2 - lon1) * rad;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(a)));
}

// ------------------------------------------------------------- connectivity

function adjacency(maze: Maze): Map<number, number[]> {
  const adj = new Map<number, number[]>();
  for (const j of maze.junctions) adj.set(j.id, []);
  for (const c of maze.corridors) {
    adj.get(c.from)?.push(c.to);
    adj.get(c.to)?.push(c.from);
  }
  return adj;
}

/** Junction IDs reachable from `start` by breadth-first search (includes start if it exists). */
export function reachableFrom(maze: Maze, start: number): Set<number> {
  const adj = adjacency(maze);
  const seen = new Set<number>();
  if (!adj.has(start)) return seen;
  seen.add(start);
  const queue: number[] = [start];
  for (let head = 0; head < queue.length; head++) {
    for (const next of adj.get(queue[head]!) ?? []) {
      if (!seen.has(next)) {
        seen.add(next);
        queue.push(next);
      }
    }
  }
  return seen;
}

/** True when every Junction is reachable from every other. An empty maze counts as not connected. */
export function isConnected(maze: Maze): boolean {
  const first = maze.junctions[0];
  if (first === undefined) return false;
  return reachableFrom(maze, first.id).size === maze.junctions.length;
}

/** True when every Power_Up Junction and the Den are reachable from Puppy_Start. */
export function allTargetsReachable(maze: Maze): boolean {
  const seen = reachableFrom(maze, maze.puppyStart);
  return seen.has(maze.den) && maze.powerUps.every((p) => seen.has(p.junctionId));
}

// ------------------------------------------------------ Floyd-Warshall (mm)

export type DistanceTable = {
  /** Junction IDs in the order used for matrix rows and columns (as in maze.junctions). */
  ids: number[];
  index: Map<number, number>;
  /** dist[i][j] in integer millimetres; Infinity when unreachable. */
  dist: number[][];
};

/** All-pairs shortest distances over corridor `length`, in integer millimetres. */
export function floydWarshallMm(maze: Maze): DistanceTable {
  const ids = maze.junctions.map((j) => j.id);
  const index = new Map<number, number>();
  ids.forEach((id, i) => index.set(id, i));
  const n = ids.length;
  const dist: number[][] = Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (_, j) => (i === j ? 0 : Infinity)),
  );
  for (const c of maze.corridors) {
    const a = index.get(c.from);
    const b = index.get(c.to);
    if (a === undefined || b === undefined || a === b) continue;
    const w = mm(c.length);
    if (w < dist[a]![b]!) {
      dist[a]![b] = w;
      dist[b]![a] = w;
    }
  }
  for (let k = 0; k < n; k++) {
    const rowK = dist[k]!;
    for (let i = 0; i < n; i++) {
      const rowI = dist[i]!;
      const dik = rowI[k]!;
      if (dik === Infinity) continue;
      for (let j = 0; j < n; j++) {
        const through = dik + rowK[j]!;
        if (through < rowI[j]!) rowI[j] = through;
      }
    }
  }
  return { ids, index, dist };
}

/** Distance in mm between two Junction IDs from a table; Infinity if either is unknown. */
export function distanceMm(table: DistanceTable, from: number, to: number): number {
  const a = table.index.get(from);
  const b = table.index.get(to);
  return a === undefined || b === undefined ? Infinity : table.dist[a]![b]!;
}

// --------------------------------------------------------------- dead ends

/** Degree per Junction: number of corridor ends on it (a self-loop counts 2). */
export function degrees(maze: Maze): Map<number, number> {
  const deg = new Map<number, number>();
  for (const j of maze.junctions) deg.set(j.id, 0);
  for (const c of maze.corridors) {
    deg.set(c.from, (deg.get(c.from) ?? 0) + 1);
    deg.set(c.to, (deg.get(c.to) ?? 0) + 1);
  }
  return deg;
}

export type DeadEnd = { junctionId: number; lengthMm: number };

/**
 * Dead ends of an output Maze. From each Degree-1 Junction, walk through Degree-2
 * Junctions until a Junction of Degree 3 or more. A walk that ends at another
 * Degree-1 Junction (an isolated path) is not a dead end and is skipped.
 */
export function deadEnds(maze: Maze): DeadEnd[] {
  const deg = degrees(maze);
  const incident = new Map<number, number[]>(); // junction -> corridor indices
  maze.corridors.forEach((c, i) => {
    for (const end of c.from === c.to ? [c.from] : [c.from, c.to]) {
      const list = incident.get(end) ?? [];
      list.push(i);
      incident.set(end, list);
    }
  });

  const result: DeadEnd[] = [];
  for (const j of maze.junctions) {
    if (deg.get(j.id) !== 1) continue;
    let current = j.id;
    let used = -1;
    let total = 0;
    let isDeadEnd = false;
    for (let guard = 0; guard <= maze.corridors.length; guard++) {
      const next = (incident.get(current) ?? []).find((i) => i !== used);
      if (next === undefined) break;
      const c = maze.corridors[next]!;
      total += mm(c.length);
      const other = c.from === current ? c.to : c.from;
      const d = deg.get(other) ?? 0;
      if (d >= 3) {
        isDeadEnd = true;
        break;
      }
      if (d !== 2 || other === current) break; // Degree 1 (isolated path) or odd shape
      current = other;
      used = next;
    }
    if (isDeadEnd) result.push({ junctionId: j.id, lengthMm: total });
  }
  return result;
}

// ------------------------------------------------------- way-keep predicate

const KEPT_HIGHWAYS = new Set([
  "residential",
  "tertiary",
  "secondary",
  "primary",
  "unclassified",
  "living_street",
  "pedestrian",
]);

/**
 * Way-keep rule written directly from Requirement 3:
 * 3.1 listed highway values are kept; 3.2/3.3 service is kept only with a non-empty name;
 * 3.4 motorway excluded; 3.5 access private/no excluded; 3.6 area=yes excluded;
 * 3.7 missing or unlisted highway excluded.
 */
export function wayIsKept(way: Pick<OsmWay, "tags">): boolean {
  const tags = way.tags;
  if (tags.area === "yes") return false;
  if (tags.access === "private" || tags.access === "no") return false;
  const highway = tags.highway;
  if (highway === undefined) return false;
  if (highway === "service") return typeof tags.name === "string" && tags.name !== "";
  return KEPT_HIGHWAYS.has(highway);
}
