// Junction-to-Corridor lookup and Treat / Power_Up tables, built once per round.
import type { Corridor, Junction, Maze } from "../maze/types";
import { cumulativeLengths, endHeading, interpolate, startHeading } from "./geometry";
import { PORTAL_ID_PREFIX, PORTAL_LENGTH_MM } from "./types";
import type { PortalLink, Position, Vec } from "./types";

const OUTWARD: Record<PortalLink["fromSide"], Vec> = {
  north: { x: 0, y: 1 },
  east: { x: 1, y: 0 },
  south: { x: 0, y: -1 },
  west: { x: -1, y: 0 },
};

/** Id of the wrap link between two Junctions. */
export const portalId = (link: PortalLink): string => `${PORTAL_ID_PREFIX}${link.from}-${link.to}`;

/** True for the Incidence of a wrap link (it has no Corridor, polyline or Treats). */
export const isPortalIncidence = (inc: { corridorId: string }): boolean => inc.corridorId.startsWith(PORTAL_ID_PREFIX);

export type Incidence = {
  corridorId: string;
  end: "start" | "end"; // which end of the Corridor touches this Junction
  other: number; // Junction_ID at the far end
  length: number; // Corridor length in metres
  lengthMm: number; // integer millimetres, Math.round(length * 1000)
  heading: Vec; // Corridor_End_Heading at this Junction
};

export type IndexedCorridor = {
  corridor: Corridor;
  cum: readonly number[]; // cumulative polyline lengths
  scale: number; // polylineLength / length
  lengthMm: number;
};

export type MazeIndex = {
  maze: Maze;
  junctions: ReadonlyMap<number, Junction>;
  corridors: ReadonlyMap<string, IndexedCorridor>;
  incident: ReadonlyMap<number, readonly Incidence[]>; // sorted by (corridorId, end)
  treatsByCorridor: ReadonlyMap<string, readonly number[]>; // Treat indexes sorted by distance
  powerUpAt: ReadonlyMap<number, number>; // Junction_ID -> Power_Up index
  portals: ReadonlyMap<string, PortalLink>; // portal id -> link; empty when the Maze has none
};

function compareIncidence(a: Incidence, b: Incidence): number {
  if (a.corridorId < b.corridorId) return -1;
  if (a.corridorId > b.corridorId) return 1;
  if (a.end === b.end) return 0;
  return a.end === "start" ? -1 : 1;
}

/**
 * SWITCH: the game and the MCP server build their planning index with this flag, so monsters plan
 * through portals. The sim can execute a `portal:` step and the flag has been true since task 8.11.
 */
export const PORTALS_IN_GAME_PLANS = true;

export type MazeIndexOptions = {
  /** Add the wrap links to the index (default true). When false the index is portal-free. */
  portals?: boolean;
};

export function buildMazeIndex(maze: Maze, options: MazeIndexOptions = {}): MazeIndex {
  const junctions = new Map<number, Junction>();
  const incident = new Map<number, Incidence[]>();
  for (const j of maze.junctions) {
    junctions.set(j.id, j);
    incident.set(j.id, []);
  }

  const corridors = new Map<string, IndexedCorridor>();
  for (const c of maze.corridors) {
    const cum = cumulativeLengths(c.polyline);
    const polyLen = cum[cum.length - 1] ?? 0;
    const lengthMm = Math.round(c.length * 1000);
    corridors.set(c.id, {
      corridor: c,
      cum,
      scale: c.length > 0 ? polyLen / c.length : 1,
      lengthMm,
    });
    const atFrom = incident.get(c.from) ?? [];
    atFrom.push({
      corridorId: c.id,
      end: "start",
      other: c.to,
      length: c.length,
      lengthMm,
      heading: startHeading(c.polyline),
    });
    incident.set(c.from, atFrom);
    const atTo = incident.get(c.to) ?? [];
    atTo.push({
      corridorId: c.id,
      end: "end",
      other: c.from,
      length: c.length,
      lengthMm,
      heading: endHeading(c.polyline),
    });
    incident.set(c.to, atTo);
  }
  const portals = new Map<string, PortalLink>();
  for (const link of options.portals === false ? [] : (maze.portals ?? [])) {
    const id = portalId(link);
    portals.set(id, link);
    const atFrom = incident.get(link.from) ?? [];
    atFrom.push({
      corridorId: id,
      end: "start",
      other: link.to,
      length: PORTAL_LENGTH_MM / 1000,
      lengthMm: PORTAL_LENGTH_MM,
      heading: OUTWARD[link.fromSide],
    });
    incident.set(link.from, atFrom);
    const atTo = incident.get(link.to) ?? [];
    atTo.push({
      corridorId: id,
      end: "end",
      other: link.from,
      length: PORTAL_LENGTH_MM / 1000,
      lengthMm: PORTAL_LENGTH_MM,
      heading: OUTWARD[link.toSide],
    });
    incident.set(link.to, atTo);
  }
  for (const list of incident.values()) list.sort(compareIncidence);

  const byCorridor = new Map<string, number[]>();
  maze.treats.forEach((t, i) => {
    const list = byCorridor.get(t.corridorId) ?? [];
    list.push(i);
    byCorridor.set(t.corridorId, list);
  });
  for (const list of byCorridor.values()) {
    list.sort((a, b) => {
      const da = maze.treats[a]?.distance ?? 0;
      const db = maze.treats[b]?.distance ?? 0;
      return da - db || a - b;
    });
  }

  const powerUpAt = new Map<number, number>();
  maze.powerUps.forEach((p, i) => {
    if (!powerUpAt.has(p.junctionId)) powerUpAt.set(p.junctionId, i);
  });

  return { maze, junctions, corridors, incident, treatsByCorridor: byCorridor, powerUpAt, portals };
}

/** Map a Position to Local_Plane coordinates. Unknown references give the origin. */
export function positionToXY(index: MazeIndex, pos: Position): Vec {
  if (pos.kind === "junction") {
    const j = index.junctions.get(pos.junctionId);
    return j ? { x: j.x, y: j.y } : { x: 0, y: 0 };
  }
  const ic = index.corridors.get(pos.corridorId);
  if (!ic) return { x: 0, y: 0 };
  return interpolate(ic.corridor.polyline, ic.cum, pos.distance * ic.scale);
}

/** One form per Position: distance 0 or the Corridor length becomes the end Junction. */
export function canonical(index: MazeIndex, pos: Position): Position {
  if (pos.kind === "junction") return pos;
  const ic = index.corridors.get(pos.corridorId);
  if (!ic) return pos;
  if (pos.distance === 0) return { kind: "junction", junctionId: ic.corridor.from };
  if (pos.distance === ic.corridor.length) return { kind: "junction", junctionId: ic.corridor.to };
  return pos;
}
