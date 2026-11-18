// Planner types. Pure type definitions, no runtime code.

export type Vec = { x: number; y: number };

/** Incidence ids of wrap links start with this; real Corridor ids never do. */
export const PORTAL_ID_PREFIX = "portal:";
/** Path_Length of a wrap link in integer millimetres. */
export const PORTAL_LENGTH_MM = 1000;
/** A wrap link between two boundary Junctions (same shape as the Maze `Portal`). */
export type PortalLink = {
  from: number;
  to: number;
  fromSide: "north" | "east" | "south" | "west";
  toSide: "north" | "east" | "south" | "west";
};

export type Position =
  | { kind: "junction"; junctionId: number }
  | { kind: "corridor"; corridorId: string; distance: number }; // 0 < distance < length

export type Traversal = {
  corridorId: string;
  fromDistance: number; // distance along the Corridor where the step starts
  toDistance: number; // where it ends; fromDistance > toDistance means travel towards `from`
  fromJunction: number | null; // Junction_ID if the step starts on a Junction, else null
  toJunction: number | null;
};

export type Plan = { steps: readonly Traversal[]; length: number }; // metres, sum of |to - from|

export type PlannerError =
  | { kind: "unknown-junction"; junctionId: number }
  | { kind: "unknown-corridor"; corridorId: string }
  | { kind: "distance-out-of-range"; corridorId: string; distance: number }
  | { kind: "invalid-snapshot"; reason: string };

export type Result<T, E> = { ok: true; value: T } | { ok: false; error: E };
