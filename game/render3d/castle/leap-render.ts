// Render helpers for the leap (characters-feel-world task 2.5). Edge module: touches the follower, the travel and the
// walk of one actor slot, never the sim.
import type { SceneHandle } from "../scene"; // type only: no import cycle at run time
import { resetActorWalk } from "../characters/gait/walk-apply";

/**
 * Treats the frame as a teleport for the follower and the walk of `slot` (0 Woody, 1 to 4 the monsters): the next
 * `stepMotion` snaps to the sim position, the travel has no previous sample (step -1) and the walk starts again, so
 * every foot re-plants. Call at arc start, every frame of an arc and while the monster is inside the castle.
 */
export function markTeleport(h: Pick<SceneHandle, "motion" | "travel" | "walks">, slot: number): void {
  h.motion[slot]!.ready = false;
  h.travel.seen[slot] = false;
  resetActorWalk(h.walks[slot]!);
}
