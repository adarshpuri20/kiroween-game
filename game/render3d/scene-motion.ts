// Render-side position smoothing for one actor (characters-feel-world M2). Reads the sim position, writes only h.motion.
import type { SceneHandle } from "./scene"; // type only: no import cycle at run time
import { stepMotion } from "./smooth-motion";
import type { Vec3 } from "./world";

/**
 * Steps the smoother of `slot` (0 Woody, 1 to 4 the monsters) and returns the smoothed Scene_Space position.
 * `sim` is the interpolated sim position; the sim state is not touched.
 */
export function smoothedActor(
  h: Pick<SceneHandle, "motion">, slot: number, sim: Vec3, yaw: number, tSec: number, epoch: number, reduceMotion: boolean,
  hold = false, maxYawRate?: number,
): Vec3 {
  // Death beat and game over: the follower stops and the actor stays where it is drawn (no slide, no pop).
  const held = h.motion[slot]!;
  if (hold && held.ready) return { x: held.x, y: sim.y, z: held.z };
  const m = stepMotion(h.motion[slot]!, { x: sim.x, y: sim.z }, yaw, tSec, epoch, reduceMotion, maxYawRate);
  h.motion[slot] = m;
  return { x: m.x, y: sim.y, z: m.z };
}
