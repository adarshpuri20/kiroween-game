// Test oracles for the planner. Written independently of planner/distances.ts:
// Floyd-Warshall over integer millimetres, no heap, no Dijkstra.
import type { Maze } from "../../maze/types";
import type { Position } from "../../planner/types";

export type AllPairs = {
  ids: readonly number[]; // Junction_IDs in the order of the matrix
  slot: ReadonlyMap<number, number>; // Junction_ID -> matrix row
  dist: readonly (readonly number[])[]; // millimetres, Infinity when unreachable
};

export type SeedCost = { junctionId: number; costMm: number };

export const toMm = (metres: number): number => Math.round(metres * 1000);

/** All-pairs shortest distances over Corridor `lengthMm`. Parallel Corridors keep the shorter one. */
export function floydWarshall(maze: Maze): AllPairs {
  const ids = maze.junctions.map((j) => j.id);
  const slot = new Map<number, number>();
  ids.forEach((id, i) => slot.set(id, i));
  const n = ids.length;
  const dist: number[][] = [];
  for (let i = 0; i < n; i++) {
    const row = new Array<number>(n).fill(Infinity);
    row[i] = 0;
    dist.push(row);
  }
  for (const c of maze.corridors) {
    const a = slot.get(c.from);
    const b = slot.get(c.to);
    if (a === undefined || b === undefined) continue;
    const w = toMm(c.length);
    if (w < dist[a]![b]!) {
      dist[a]![b] = w;
      dist[b]![a] = w;
    }
  }
  for (let k = 0; k < n; k++) {
    for (let i = 0; i < n; i++) {
      const dik = dist[i]![k]!;
      if (dik === Infinity) continue;
      for (let j = 0; j < n; j++) {
        const via = dik + dist[k]![j]!;
        if (via < dist[i]![j]!) dist[i]![j] = via;
      }
    }
  }
  return { ids, slot, dist };
}

/**
 * Junctions a Position can leave through, with the cost in millimetres to reach each.
 * A Junction costs 0. A mid-Corridor Position reaches `from` at its distance and `to`
 * at the rest of the Corridor. Unknown references give an empty list.
 */
export function expandPosition(maze: Maze, pos: Position): SeedCost[] {
  if (pos.kind === "junction") {
    return maze.junctions.some((j) => j.id === pos.junctionId)
      ? [{ junctionId: pos.junctionId, costMm: 0 }]
      : [];
  }
  const c = maze.corridors.find((x) => x.id === pos.corridorId);
  if (!c) return [];
  const lengthMm = toMm(c.length);
  const toFrom = Math.min(lengthMm, Math.max(0, toMm(pos.distance)));
  return [
    { junctionId: c.from, costMm: toFrom },
    { junctionId: c.to, costMm: lengthMm - toFrom },
  ];
}

/** Shortest distance in millimetres between two Positions, or Infinity if unreachable or unknown. */
export function referenceShortestMm(maze: Maze, a: Position, b: Position, fw?: AllPairs): number {
  const apsp = fw ?? floydWarshall(maze);
  let best = Infinity;
  for (const s of expandPosition(maze, a)) {
    for (const t of expandPosition(maze, b)) {
      const row = apsp.slot.get(s.junctionId);
      const col = apsp.slot.get(t.junctionId);
      if (row === undefined || col === undefined) continue;
      best = Math.min(best, s.costMm + apsp.dist[row]![col]! + t.costMm);
    }
  }
  if (a.kind === "corridor" && b.kind === "corridor" && a.corridorId === b.corridorId) {
    const c = maze.corridors.find((x) => x.id === a.corridorId);
    if (c) {
      const lengthMm = toMm(c.length);
      const da = Math.min(lengthMm, Math.max(0, toMm(a.distance)));
      const db = Math.min(lengthMm, Math.max(0, toMm(b.distance)));
      best = Math.min(best, Math.abs(da - db));
    }
  }
  return best;
}

/** Shortest distance in metres between two Positions (Infinity if none). */
export function referenceShortestLength(maze: Maze, a: Position, b: Position, fw?: AllPairs): number {
  const mm = referenceShortestMm(maze, a, b, fw);
  return mm === Infinity ? Infinity : mm / 1000;
}

// ---------------------------------------------------------------------------
// Reference turn choice (Requirements 4.6, 4.7, 5.3, 5.4, 5.6). Written from the
// requirements with angles in degrees, independent of game/sim/turn.ts.
// ---------------------------------------------------------------------------

export type TurnOption = {
  corridorId: string;
  end: "start" | "end";
  heading: { x: number; y: number };
};

export type ReferenceTurn = { corridorId: string; end: "start" | "end"; usedPressed: boolean } | null;

const ANGLE_EPS_DEG = 1e-6;

function angleDeg(a: { x: number; y: number }, b: { x: number; y: number }): number {
  const c = Math.max(-1, Math.min(1, a.x * b.x + a.y * b.y));
  return (Math.acos(c) * 180) / Math.PI;
}

function byId(a: TurnOption, b: TurnOption): number {
  if (a.corridorId !== b.corridorId) return a.corridorId < b.corridorId ? -1 : 1;
  if (a.end === b.end) return 0;
  return a.end === "start" ? -1 : 1;
}

/** Smallest angle to `toward`, ties (within ANGLE_EPS_DEG) to the smaller (corridorId, end). */
function smallestAngle(options: readonly TurnOption[], toward: { x: number; y: number }): TurnOption | null {
  if (options.length === 0) return null;
  const scored = options.map((o) => ({ o, a: angleDeg(toward, o.heading) }));
  const min = Math.min(...scored.map((s) => s.a));
  const tied = scored.filter((s) => s.a <= min + ANGLE_EPS_DEG).map((s) => s.o);
  return [...tied].sort(byId)[0] ?? null;
}

export function referenceTurn(
  options: readonly TurnOption[],
  pressed: { x: number; y: number } | null,
  heading: { x: number; y: number },
  arrivedBy: { corridorId: string; end: "start" | "end" } | null,
  toleranceDeg: number,
): ReferenceTurn {
  // Dead_End (kiro-review-fixes 2): with one street that is the way he came (or at the round start, arrivedBy null),
  // any press takes it.
  if (pressed !== null && options.length === 1) {
    const only = options[0]!;
    if (!arrivedBy || (only.corridorId === arrivedBy.corridorId && only.end === arrivedBy.end)) {
      return { corridorId: only.corridorId, end: only.end, usedPressed: true };
    }
  }
  if (pressed !== null) {
    const ok = options.filter((o) => angleDeg(pressed, o.heading) <= toleranceDeg + ANGLE_EPS_DEG);
    const pick = smallestAngle(ok, pressed);
    if (pick) return { corridorId: pick.corridorId, end: pick.end, usedPressed: true };
  }
  const rest = options.filter(
    (o) => !(arrivedBy && o.corridorId === arrivedBy.corridorId && o.end === arrivedBy.end),
  );
  const pick = smallestAngle(rest, heading);
  return pick ? { corridorId: pick.corridorId, end: pick.end, usedPressed: false } : null;
}
