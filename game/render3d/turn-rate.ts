// Per-actor cap on the rendered yaw rate (characters-feel-world task 15.5, design G.4; orchestrator decision 2026-11-19).
// Renderer only: the sim facing, the planner and the sim positions are unchanged; only Woody's drawn facing lags at a
// sharp corner, so his diagonal leg pairs can step around it without a planted foot skating.
import { MAX_YAW_RATE } from "./smooth-motion";

const TAU = Math.PI * 2;
const DEG = Math.PI / 180;
const FRAME_S = 1 / 60;

/**
 * Woody's yaw rate (rad/s) at a sharp corner: 7 degrees per 60 fps frame (the others keep MAX_YAW_RATE, 14 degrees).
 * Measured with the Foot_Skate harness (task 15.5): 7 keeps every junction contact within 0.05 x S x factor at 0.5 to
 * 1.1 times his speed (worst 0.43); 8 passes 0.5, 1 and 1.1 but not 0.7 (1.08); 9 fails at 1.1 (1.31).
 */
export const WOODY_SHARP_YAW_RATE = (7 * DEG) / FRAME_S;
/**
 * A corner is sharp while the rendered yaw is more than this (rad) from the sim facing. The follower's exponential
 * step (smooth-motion.ts) is under 7 degrees below a 16.4 degree gap, so the cap only acts on a junction turn's
 * first frames; an arc or a small heading change is never slowed.
 */
export const SHARP_TURN_RAD = 20 * DEG;

/** Absolute shortest angle between two yaws, in [0, pi]. */
function gapRad(a: number, b: number): number {
  const d = Math.abs((a - b) % TAU);
  return d > Math.PI ? TAU - d : d;
}

/**
 * Yaw rate cap (rad/s) for the follower of `slot` (0 Woody, 1 to 4 the monsters) this frame. Woody turning a sharp
 * corner (the rendered yaw `yaw` is more than SHARP_TURN_RAD from the sim facing `target`) gets WOODY_SHARP_YAW_RATE;
 * every other case keeps MAX_YAW_RATE. Never above MAX_YAW_RATE, so the 15 degree per frame bound holds.
 */
export function yawRateCap(slot: number, yaw: number, target: number, rate = WOODY_SHARP_YAW_RATE, sharp = SHARP_TURN_RAD): number {
  if (slot !== 0) return MAX_YAW_RATE;
  return gapRad(yaw, target) > sharp ? Math.min(rate, MAX_YAW_RATE) : MAX_YAW_RATE;
}
