// Star dome points. Pure and deterministic for a given seed.
import { mulberry32 } from "./prng";

export const STAR_RADIUS = 400;

/** `count` points (x, y, z triples) on the upper hemisphere of radius 400 m. */
export function starPoints(seed: number, count: number): Float32Array {
  const n = Math.max(0, Math.floor(count));
  const out = new Float32Array(n * 3);
  const rand = mulberry32((seed ^ 0x5354_4152) >>> 0);
  for (let i = 0; i < n; i++) {
    const y = rand(); // uniform in height gives a uniform sphere
    const theta = rand() * 2 * Math.PI;
    const r = Math.sqrt(1 - y * y);
    out[i * 3] = STAR_RADIUS * r * Math.cos(theta);
    out[i * 3 + 1] = STAR_RADIUS * y;
    out[i * 3 + 2] = STAR_RADIUS * r * Math.sin(theta);
  }
  return out;
}
