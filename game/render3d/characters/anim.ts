/**
 * Pure animation constants and the caught squash (characters-feel-world C.7). Since task 15.5 the run swing, chase
 * lean and idle breathing are the Walk_Pose (gait/body-motion.ts), which reads the constants below; `runPose`,
 * `chaseLean` and `idlePose` are gone. `caughtPose` stays for the death beat (death-beat.ts).
 * Under `reduceMotion: true` `caughtPose` returns `{ boneDeltas: {} }`. No randomness.
 */

export type BoneDelta = { rx?: number; ry?: number; rz?: number; sx?: number };
export type PoseDelta = { boneDeltas: Record<string, BoneDelta> };

/** Idle breathing period: about 1.5 s at 60 ticks per second. */
export const IDLE_PERIOD_TICKS = 90;
/** Idle slot offset in ticks, so the five characters do not breathe in unison. */
export const IDLE_SLOT_TICKS = 7;
/** Speed (m/s) at which the chase lean is at its maximum. */
export const CHASE_THRESHOLD = 30;
/** Maximum forward lean (rad), about 15 degrees. */
export const CHASE_LEAN_MAX = 0.26;
/** Caught squash: ticks to reach the full squash, ticks to restore, and the depth. */
export const CAUGHT_SQUASH_TICKS = 6;
export const CAUGHT_RESTORE_TICKS = 12;
export const CAUGHT_DEPTH = 0.3;

const EMPTY = (): PoseDelta => ({ boneDeltas: {} });

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

/** Squash on the body bone's X scale: 1 down to 0.7 over 6 ticks, then back to 1 over the next 12. */
export function caughtPose(tick: number, reduceMotion: boolean): PoseDelta {
  if (reduceMotion) return EMPTY();
  const down = clamp(tick / CAUGHT_SQUASH_TICKS, 0, 1);
  const up = clamp((tick - CAUGHT_SQUASH_TICKS) / CAUGHT_RESTORE_TICKS, 0, 1);
  return { boneDeltas: { body: { sx: 1 - CAUGHT_DEPTH * down * (1 - up) } } };
}
