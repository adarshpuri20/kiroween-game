// Wolfy, the Scent_Tracker: heads for the oldest trail point still ahead of him.
import type { MazeIndex } from "./maze-index";
import type { MonsterView, PersonalityTarget, WorldSnapshot } from "./monster-types";
import { pathLength } from "./path-length";
import type { PlannerError, Result } from "./types";

/**
 * Target is the first trail entry (oldest first) whose Path_Length from `self.pos`
 * is greater than `params.trailReach`; with no such entry, or an empty trail, Woody's Position.
 */
export function wolfyTarget(
  index: MazeIndex,
  self: MonsterView,
  world: WorldSnapshot,
): Result<PersonalityTarget, PlannerError> {
  for (const point of world.trail) {
    const d = pathLength(index, self.pos, point);
    if (!d.ok) return d;
    if (d.value > world.params.trailReach) {
      return { ok: true, value: { target: point, intentKind: "following", charging: false } };
    }
  }
  return {
    ok: true,
    value: { target: world.woody.pos, intentKind: "following", charging: false },
  };
}
