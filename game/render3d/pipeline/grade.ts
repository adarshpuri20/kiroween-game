// Colour grade maths (design.md, "9. Colour grade"; Requirements 9.1 to 9.3, 9.5, 9.8).
// A luminance-preserving split tone on linear display colour (after tone mapping, before sRGB encoding).
// `grade-pass.ts` builds its GLSL from the constants below, so the shader and this function cannot differ.

export type Rgb = readonly [number, number, number];

/** Gains applied in the shadows (cool) and in the lamplight (warm). */
export const GRADE_SHADOW_GAINS: Rgb = [0.94, 0.99, 1.08];
export const GRADE_LIGHT_GAINS: Rgb = [1.08, 1.0, 0.9];
/** Linear luminance where the shadow tint ends. */
export const GRADE_W_LOW = 0.08;
/** Linear luminance where the lamplight tint is full. */
export const GRADE_W_HIGH = 0.5;

const LR = 0.2126;
const LG = 0.7152;
const LB = 0.0722;

export function luminance(rgb: Rgb): number {
  return LR * rgb[0] + LG * rgb[1] + LB * rgb[2];
}

function smoothstep(a: number, b: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/**
 * Split tone. `strength` 0 is a pass-through, 1 is the full grade (values between mix the gains).
 * The gains are normalised so the linear luminance of a colour stays the same; only a channel that
 * clamps at 1 can lower it.
 */
export function gradeColour(rgb: Rgb, strength = 1): [number, number, number] {
  const s = Math.min(1, Math.max(0, strength));
  const y = luminance(rgb);
  const w = smoothstep(GRADE_W_LOW, GRADE_W_HIGH, y);
  const g: [number, number, number] = [0, 0, 0];
  for (let i = 0; i < 3; i++) {
    const full = GRADE_SHADOW_GAINS[i]! + (GRADE_LIGHT_GAINS[i]! - GRADE_SHADOW_GAINS[i]!) * w;
    g[i] = full;
  }
  // Tint, then rescale so the colour keeps its own luminance. (Normalising the gains alone only preserves the
  // luminance of a neutral grey; a coloured pixel needs this per-pixel rescale.)
  const tinted: [number, number, number] = [rgb[0] * g[0], rgb[1] * g[1], rgb[2] * g[2]];
  const yt = luminance(tinted);
  const k = yt > 0 ? y / yt : 1;
  const out: [number, number, number] = [0, 0, 0];
  for (let i = 0; i < 3; i++) {
    const graded = Math.min(1, Math.max(0, tinted[i]! * k));
    out[i] = rgb[i]! + (graded - rgb[i]!) * s;
  }
  return out;
}
