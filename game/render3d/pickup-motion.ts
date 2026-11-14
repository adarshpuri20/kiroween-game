// Pure pickup hover, bob and spin (spec visual-pipeline-characters, task 4.1).
// Phase comes from the sim tick and a seeded per-index hash. No unseeded randomness, no clock.
import { hash32 } from "./prng";

export const BOB_AMPLITUDE_M = 0.3; // peak to peak 0.6 m
export const TREAT_HOVER_M = 2.2; // times the pickup scale
export const PUMPKIN_HOVER_M = 3.0; // times the pickup scale

const TWO_PI = Math.PI * 2;
const HASH_RANGE = 4294967296; // 2^32
const PHASE_SALT = 0x51ed27;

function phase(tick: number, index: number): number {
  return tick / 20 + (hash32(index, PHASE_SALT) * TWO_PI) / HASH_RANGE;
}

/** Vertical offset in metres, within +-BOB_AMPLITUDE_M. 0 under Reduce_Motion. */
export function bobOffset(tick: number, index: number, reduceMotion: boolean): number {
  if (reduceMotion) return 0;
  return BOB_AMPLITUDE_M * Math.sin(phase(tick, index));
}

/** Yaw in radians, in [0, 2pi). 0 under Reduce_Motion. */
export function spinYaw(tick: number, index: number, reduceMotion: boolean): number {
  if (reduceMotion) return 0;
  const p = phase(tick, index) % TWO_PI;
  return p < 0 ? p + TWO_PI : p;
}
