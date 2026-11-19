/**
 * Distance travelled per actor (characters-feel-world M4, Properties 17 and 18). `Travel` accumulates metres per
 * actor, and `advanceTravel` turns them into cycles of `strideM x factor`. Since task 15.5 the pose itself is the
 * Walk_Pose (gait/walk-apply.ts), which reads `Travel.step` each frame; `writePose` and `applyAnim` are gone.
 */

/** Default metres of ground per leg cycle at model scale 1 (the Gait_Profile stride replaces it in the walk). */
export const STRIDE_M = 10;
/** A per-frame step longer than this is a teleport (reset, respawn) and adds no distance. */
export const MAX_STEP_M = 20;
/** A frame gap longer than this (s) is a pause or tab switch: the walk holds its eased state. */
export const MAX_GAIT_DT_S = 0.25;

export type Travel = {
  cycles: number[]; lastX: number[]; lastZ: number[]; seen: boolean[];
  /** Ground covered in the last `advanceTravel` call (m); -1 when that call skipped a teleport or the first sample. */
  step: number[];
  /** Render time of the last walk update (s), so the walk can take the frame gap. */
  lastT: number[];
};

export function createTravel(n: number): Travel {
  const zeros = () => Array.from({ length: n }, () => 0);
  return { cycles: zeros(), lastX: zeros(), lastZ: zeros(), seen: Array.from({ length: n }, () => false), step: zeros(), lastT: zeros() };
}

/**
 * Adds the ground covered since the last call, divided by `strideM * factor`, and returns the phase in cycles.
 * Steps above `MAX_STEP_M` add nothing. The phase never resets (a turn is just another step). Under Reduce_Motion
 * no distance is added to `cycles` (Property 18); `step` is still written, so the calmer walk keeps its phase
 * (G.6). Pure in the position stream.
 */
export function advanceTravel(
  t: Travel, slot: number, x: number, z: number, factor = 1, reduceMotion = false, strideM = STRIDE_M,
): number {
  t.step[slot] = -1;
  if (t.seen[slot]) {
    const d = Math.hypot(x - t.lastX[slot]!, z - t.lastZ[slot]!);
    if (d <= MAX_STEP_M) {
      t.step[slot] = d;
      if (!reduceMotion && factor > 0) t.cycles[slot] = t.cycles[slot]! + d / (strideM * factor);
    }
  }
  t.seen[slot] = true;
  t.lastX[slot] = x;
  t.lastZ[slot] = z;
  return t.cycles[slot]!;
}
