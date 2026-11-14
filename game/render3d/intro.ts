// Pure Intro_Shot progress functions. A function of the Game_State tick only; no clock, no Three.js.
import { TILT_DEG } from "./camera";

export const INTRO_SECONDS = 1.5;
/** Largest start delay (as a fraction of the intro) that a building's jitter can add. */
const MAX_RISE_DELAY = 0.3;

const clamp01 = (v: number): number => (v <= 0 ? 0 : v >= 1 ? 1 : v);

/** Intro progress 0..1 from the tick. Always 1 when Reduce_Motion is on or the input is not finite. */
export function introProgress(tick: number, tickRate: number, reduceMotion: boolean): number {
  if (reduceMotion) return 1;
  const total = INTRO_SECONDS * tickRate;
  if (!Number.isFinite(tick) || !Number.isFinite(total) || total <= 0) return 1;
  return clamp01(tick / total);
}

/** Ease-out cubic on 0..1 (input clamped). 0 maps to 0 and 1 maps to 1. */
export function easeOutCubic(t: number): number {
  const c = clamp01(t);
  const inv = 1 - c;
  return 1 - inv * inv * inv;
}

/** Camera tilt from vertical, in degrees: 0 (top-down) at progress 0, TILT_DEG at progress 1. */
export function introTiltDeg(progress: number): number {
  return TILT_DEG * easeOutCubic(progress);
}

/**
 * Building height scale 0..1. `jitter01` (0..1, per building) delays the start by up to 30% of the
 * intro so buildings rise in a stagger. 0 at progress 0 and 1 at progress 1 for every jitter.
 */
export function introRise(progress: number, jitter01: number): number {
  const p = clamp01(progress);
  if (p >= 1) return 1;
  const delay = clamp01(jitter01) * MAX_RISE_DELAY;
  return easeOutCubic((p - delay) / (1 - MAX_RISE_DELAY));
}
