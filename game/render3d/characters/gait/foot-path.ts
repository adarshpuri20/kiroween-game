/**
 * Foot trajectory: stance, swing and vault lift (G.3). Pure scalar functions, no allocation.
 * All offsets are along the heading, from the foot's rest position (model units). `u` is the limb's own cycle position.
 */
const PI = Math.PI;

/** Stance: the foot moves back at exactly the ground speed, `a(u) = S (beta/2 - u)`, slope -S per cycle. */
export function stanceOffset(strideM: number, beta: number, u: number): number {
  return strideM * (beta / 2 - u);
}

/** Swing parameter `s = (u - beta) / (1 - beta)` in [0, 1]. */
export function swingParam(u: number, beta: number): number {
  const s = (u - beta) / (1 - beta);
  return s < 0 ? 0 : s > 1 ? 1 : s;
}

/**
 * Swing forward position: cubic Hermite from `a0` to `a1` with both end slopes equal to the stance slope
 * (`-S (1 - beta)` per unit of `s`), so the foot lifts and lands at the ground speed.
 */
export function swingForward(a0: number, a1: number, strideM: number, beta: number, s: number): number {
  const m = -strideM * (1 - beta);
  const s2 = s * s;
  const s3 = s2 * s;
  return (2 * s3 - 3 * s2 + 1) * a0 + (s3 - 2 * s2 + s) * m + (-2 * s3 + 3 * s2) * a1 + (s3 - s2) * m;
}

/** Smooth 0 to 1 blend for the lateral move during a swing. */
export function swingLateral(z0: number, z1: number, s: number): number {
  const t = s * s * (3 - 2 * s);
  return z0 + (z1 - z0) * t;
}

/** Lift above the ground: `clearance x sin^2(pi s)`, zero slope at both ends. */
export function liftHeight(clearance: number, s: number): number {
  const v = Math.sin(PI * s);
  return clearance * v * v;
}
