// Vertex_Colour_Gradient for Actors (visual-pipeline-characters, Requirement 20.1).
// Heads and upper bodies keep the full colour; feet get darker and calmer.
// Pure functions on linear RGB triples. No Three.js import, no clock, no randomness.
// Task 3.7 final numbers: RAMP_FOOT 0.72 (unchanged), RAMP_HEAD 1.0, SAT_FOOT 0.85, tuned with ACTOR_LIFT 1.5
// and RIM_STRENGTH 0.45. RAMP_FOOT 0.85 was tried and rejected: it made the upper third no lighter than the lower
// third for Mummie active and Franky frightened (Requirement 20.2), so the lift carries the mean Value instead.

export type Vec3Linear = readonly [number, number, number];

/** Value multiplier at the feet. */
export const RAMP_FOOT = 0.72;
/** Value multiplier at the head. */
export const RAMP_HEAD = 1.0;
/** Saturation multiplier at the feet (calmer). */
export const SAT_FOOT = 0.85;

function smooth01(t: number): number {
  const x = Number.isFinite(t) ? Math.min(1, Math.max(0, t)) : 0;
  return x * x * (3 - 2 * x);
}

/** RAMP_FOOT at t = 0, RAMP_HEAD at t = 1, smoothstep between, non-decreasing. t is clamped to [0, 1]. */
export function valueRamp(t: number): number {
  return RAMP_FOOT + (RAMP_HEAD - RAMP_FOOT) * smooth01(t);
}

/**
 * Scales the colour's value (largest channel) by `valueRamp(t)` and its saturation by a factor that
 * goes from SAT_FOOT at the feet to 1 at the head. Hue is kept. The value is non-decreasing in t.
 */
export function gradientColour(base: Vec3Linear, t: number): [number, number, number] {
  const [r, g, b] = base;
  const mx = Math.max(r, g, b);
  if (!(mx > 0)) return [r, g, b];
  const w = smooth01(t);
  const v = mx * valueRamp(t);
  const mn = Math.min(r, g, b);
  if (mx === mn) return [v, v, v];
  const sat = ((mx - mn) / mx) * (SAT_FOOT + (1 - SAT_FOOT) * w);
  const ch = (c: number): number => v * (1 - (sat * (mx - c)) / (mx - mn));
  return [ch(r), ch(g), ch(b)];
}
