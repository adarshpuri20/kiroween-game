/**
 * Pure animation functions (characters-feel-world C.7). Each returns bone deltas that scene.ts adds to the
 * existing rig uniforms (see anim-rig.ts). Nothing here builds or changes geometry.
 *
 * Bone names and where they land:
 *   "body": rz is added to `inner.rotation.z` (forward lean / breathing); sx is an absolute X scale (squash).
 *   "legs": rz is the leg swing angle written to `uSwing` (leg A swings +rz, leg B -rz: antiphase in the shader).
 *   "ear":  rz is added to `uEar`.
 * Under `reduceMotion: true` every function returns `{ boneDeltas: {} }`. No randomness: the slot offsets are fixed.
 */

export type BoneDelta = { rx?: number; ry?: number; rz?: number; sx?: number };
export type PoseDelta = { boneDeltas: Record<string, BoneDelta> };

/** About 1.5 s at 60 ticks per second. */
export const IDLE_PERIOD_TICKS = 90;
/** One idle (breathing) cycle is this many ticks long; kept as a multiple of 60 / 2 so it aligns with the tick rate. */
export const RUN_PERIOD_TICKS = 20;

/** Breathing wobble amplitude on the body bone (rad). */
export const BREATH_AMP = 0.04;
/** Ear sway amplitude while idle (rad). */
export const IDLE_EAR_AMP = 0.12;
/** Idle slot offset in ticks, so the five characters do not breathe in unison. */
export const IDLE_SLOT_TICKS = 7;
/** Run slot offset in cycles, for the same reason. */
export const RUN_SLOT_CYCLES = 0.13;
/** Largest leg swing (rad) and the speed (m/s) at which it is reached. */
export const RUN_LEG_AMP = 0.5;
export const RUN_REF_SPEED = 20;
/** Speed (m/s) at which the chase lean is at its maximum. */
export const CHASE_THRESHOLD = 30;
/** Maximum forward lean (rad), about 15 degrees. */
export const CHASE_LEAN_MAX = 0.26;
/** Caught squash: ticks to reach the full squash, ticks to restore, and the depth. */
export const CAUGHT_SQUASH_TICKS = 6;
export const CAUGHT_RESTORE_TICKS = 12;
export const CAUGHT_DEPTH = 0.3;

const TAU = Math.PI * 2;
const EMPTY = (): PoseDelta => ({ boneDeltas: {} });

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

/** Breathing on the body bone and a gentle ear sway. Period `IDLE_PERIOD_TICKS`, offset `slot * 7` ticks. */
export function idlePose(tick: number, slot: number, reduceMotion: boolean): PoseDelta {
  if (reduceMotion) return EMPTY();
  const a = (TAU * (tick + slot * IDLE_SLOT_TICKS)) / IDLE_PERIOD_TICKS;
  return { boneDeltas: { body: { rz: BREATH_AMP * Math.sin(a) }, ear: { rz: IDLE_EAR_AMP * Math.sin(a - 1) } } };
}

/**
 * Leg swing. `phase` is in cycles and comes from the caller (distance travelled divided by the stride), so the walk
 * cycle follows the ground covered, not the clock. `speed` (m/s) scales the amplitude up to `RUN_REF_SPEED`.
 * `RUN_PERIOD_TICKS` is the nominal tick length of one cycle at full speed, for callers that have no distance.
 */
export function runPose(phase: number, slot: number, speed: number, reduceMotion: boolean): PoseDelta {
  if (reduceMotion) return EMPTY();
  const amp = RUN_LEG_AMP * clamp(speed / RUN_REF_SPEED, 0, 1);
  return { boneDeltas: { legs: { rz: amp * Math.sin(TAU * (phase + slot * RUN_SLOT_CYCLES)) } } };
}

/** Forward tilt of the body bone: `rz = -clamp(speed / CHASE_THRESHOLD, 0, 1) * 0.26`. Monotone in speed. */
export function chaseLean(speed: number, reduceMotion: boolean): PoseDelta {
  if (reduceMotion) return EMPTY();
  return { boneDeltas: { body: { rz: -clamp(speed / CHASE_THRESHOLD, 0, 1) * CHASE_LEAN_MAX } } };
}

/** Squash on the body bone's X scale: 1 down to 0.7 over 6 ticks, then back to 1 over the next 12. */
export function caughtPose(tick: number, reduceMotion: boolean): PoseDelta {
  if (reduceMotion) return EMPTY();
  const down = clamp(tick / CAUGHT_SQUASH_TICKS, 0, 1);
  const up = clamp((tick - CAUGHT_SQUASH_TICKS) / CAUGHT_RESTORE_TICKS, 0, 1);
  return { boneDeltas: { body: { sx: 1 - CAUGHT_DEPTH * down * (1 - up) } } };
}
