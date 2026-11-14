// Visibility rules: the Environment_Value_Band and the saturation limits. Pure, no GL, no three.
// Environment surfaces stay quiet (low value, low saturation); Actors sit above the band with
// a saturated body colour. See Requirement 17.

/** Linear-light RGB triple, each channel nominally 0..1. */
export type Vec3 = readonly [number, number, number];

/** Lowest rendered Value (relative luminance) allowed for an Environment surface. */
export const ENV_VALUE_MIN = 0.01;
/** Highest rendered Value allowed for an Environment surface. */
export const ENV_VALUE_MAX = 0.12;
/** Highest HSL saturation of an Environment base colour. */
export const ENV_SAT_MAX = 0.45;
/** Lowest HSL saturation of an Actor's main body colour. */
export const ACTOR_SAT_MIN = 0.45;

/** WCAG relative luminance of a LINEAR RGB triple. */
export function relativeLuminance(linear: Vec3): number {
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

/** HSL saturation (0..1) of a `#rrggbb` colour. Throws on a malformed colour. */
export function hslSaturation(hex: string): number {
  const m = /^#([0-9a-fA-F]{6})$/.exec(hex);
  const digits = m?.[1];
  if (digits === undefined) throw new Error(`Invalid colour: ${hex}`);
  const n = parseInt(digits, 16);
  const r = ((n >> 16) & 0xff) / 255;
  const g = ((n >> 8) & 0xff) / 255;
  const b = (n & 0xff) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  if (d === 0) return 0;
  const l = (max + min) / 2;
  return d / (1 - Math.abs(2 * l - 1));
}

/** True when `value` lies inside the Environment_Value_Band (inclusive). */
export function inEnvironmentBand(value: number): boolean {
  return value >= ENV_VALUE_MIN && value <= ENV_VALUE_MAX;
}
