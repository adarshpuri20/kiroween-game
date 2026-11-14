// Woody's next Junction and the point a fixed distance ahead of him (used by Drac and Mummie).
import type { MazeIndex } from "./maze-index";
import type { WorldSnapshot } from "./monster-types";
import type { Position } from "./types";

type WoodyView = WorldSnapshot["woody"];

export type JunctionAhead = {
  junctionId: number; // J1
  distance: number; // metres from Woody to J1 along his Corridor (0 at a Junction)
};

export type LookAhead = {
  target: Position;
  anchor: number; // J1: the Junction whose label names the target
};

/** J1: the Corridor end in Woody's direction, or the Junction he stands on. Null for an unknown reference. */
export function nextJunctionAhead(index: MazeIndex, woody: WoodyView): JunctionAhead | null {
  const pos = woody.pos;
  if (pos.kind === "junction") {
    return index.junctions.has(pos.junctionId) ? { junctionId: pos.junctionId, distance: 0 } : null;
  }
  const ic = index.corridors.get(pos.corridorId);
  if (!ic) return null;
  const c = ic.corridor;
  return woody.dir === 1
    ? { junctionId: c.to, distance: c.length - pos.distance }
    : { junctionId: c.from, distance: pos.distance };
}

/**
 * J1 when it is at most `lookAhead` metres away, otherwise the Corridor Position
 * exactly `lookAhead` metres ahead of Woody on his current Corridor.
 */
export function lookAheadTarget(
  index: MazeIndex,
  woody: WoodyView,
  lookAhead: number,
): LookAhead | null {
  const j1 = nextJunctionAhead(index, woody);
  if (!j1) return null;
  const junctionTarget: LookAhead = {
    target: { kind: "junction", junctionId: j1.junctionId },
    anchor: j1.junctionId,
  };
  if (j1.distance <= lookAhead || woody.pos.kind !== "corridor") return junctionTarget;
  return {
    target: {
      kind: "corridor",
      corridorId: woody.pos.corridorId,
      distance: woody.pos.distance + woody.dir * lookAhead,
    },
    anchor: j1.junctionId,
  };
}
