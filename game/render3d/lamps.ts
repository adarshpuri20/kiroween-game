// Gaslamp positions and flicker. Pure: no Three.js, no I/O, no Math.random.
import type { Maze } from "../../maze/types";
import { hash32 } from "./prng";
import { toScene, type Vec3 } from "./world";

export const LAMP_BASE = 0.85;
export const LAMP_SWING = 0.15;
export const LAMP_MIN = LAMP_BASE - LAMP_SWING; // 0.7
export const LAMP_MAX = LAMP_BASE + LAMP_SWING; // 1.0
/** Ticks per noise lattice step (smaller is faster flicker). */
const NOISE_PERIOD = 6;

/** One lamp per junction, at ground level, in Scene_Space. */
export function lampPositions(maze: Maze): Vec3[] {
  return maze.junctions.map((j) => toScene(j.x, j.y, 0));
}

/** Lattice value in [-1, 1], from the integer hash. */
function lattice(i: number, index: number, seed: number): number {
  const h = hash32(hash32(seed | 0, index | 0), i | 0);
  return (h / 4294967295) * 2 - 1;
}

/** Smooth signed value noise in [-1, 1] along the time axis. */
function signedNoise(t: number, index: number, seed: number): number {
  const i0 = Math.floor(t);
  const f = t - i0;
  const s = f * f * (3 - 2 * f);
  const a = lattice(i0, index, seed);
  const b = lattice(i0 + 1, index, seed);
  return a + (b - a) * s;
}

/**
 * Lamp brightness factor in [0.7, 1.0]. Constant 0.85 when Reduce_Motion is on.
 * Signed noise in [-1, 1] makes the whole 0.7 to 1.0 range reachable.
 */
export function lampIntensity(tick: number, index: number, seed: number, reduceMotion: boolean): number {
  if (reduceMotion) return LAMP_BASE;
  const v = LAMP_BASE + LAMP_SWING * signedNoise(tick / NOISE_PERIOD, index, seed);
  return Math.min(LAMP_MAX, Math.max(LAMP_MIN, v));
}
