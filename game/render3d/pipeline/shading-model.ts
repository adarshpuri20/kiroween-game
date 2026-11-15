// CPU mirror of how Renderer_3D lights, tone maps and encodes an upward-facing Lambert surface.
// Used by the contrast and visibility tests. Pure, no GL.
//
// Three.js (physical lights, r155 and later): radiance = albedo / PI * intensity * lightColour * cos.
// Hemisphere light: irradiance = mix(groundColour, skyColour, 0.5 + 0.5 * n.y) * intensity.
// Tone mapping: ACESFilmicToneMapping at exposure 1 (the RRT and ODT fit from three.js).
// Surfaces are modelled as facing up (n = (0, 1, 0)); walls and pickups are not covered here.
import {
  HEMI_INTENSITY,
  HEMI_SKY_COLOUR,
  HEMI_GROUND_COLOUR,
  KEY_DIR,
  MOON_COLOUR,
  MOON_INTENSITY,
} from "../lighting";
import { BAND_B } from "../city/environment-band";
import { relativeLuminance, type Vec3 } from "../visibility";

/** Rendered luminance the street must not exceed (Requirement 8.6, 9.10). */
export const ASPHALT_RENDERED_MAX_LUM = BAND_B.asphalt.max;

/** sRGB electro-optical transfer: encoded 0..1 to linear 0..1. */
export function srgbToLinear(c: number): number {
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

/** sRGB opto-electronic transfer: linear 0..1 to encoded 0..1 (input clamped to 0..1). */
export function linearToSrgb(c: number): number {
  const v = Math.min(1, Math.max(0, c));
  return v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055;
}

/** `#rrggbb` to linear RGB. Throws on a malformed colour. */
export function hexToLinear(hex: string): Vec3 {
  const m = /^#([0-9a-fA-F]{6})$/.exec(hex);
  const digits = m?.[1];
  if (digits === undefined) throw new Error(`Invalid colour: ${hex}`);
  const n = parseInt(digits, 16);
  return [srgbToLinear(((n >> 16) & 0xff) / 255), srgbToLinear(((n >> 8) & 0xff) / 255), srgbToLinear((n & 0xff) / 255)];
}

function fit(v: number): number {
  const a = v * (v + 0.0245786) - 0.000090537;
  const b = v * (0.983729 * v + 0.432951) + 0.238081;
  return a / b;
}

/** three.js ACESFilmicToneMapping at exposure 1. Input linear (>= 0), output linear in [0, 1]. */
export function acesFilmic(c: Vec3): Vec3 {
  const r = Math.max(0, c[0]) / 0.6;
  const g = Math.max(0, c[1]) / 0.6;
  const b = Math.max(0, c[2]) / 0.6;
  const ir = 0.59719 * r + 0.35458 * g + 0.04823 * b;
  const ig = 0.076 * r + 0.90834 * g + 0.01566 * b;
  const ib = 0.0284 * r + 0.13383 * g + 0.83777 * b;
  const fr = fit(ir);
  const fg = fit(ig);
  const fb = fit(ib);
  const or = 1.60475 * fr - 0.53108 * fg - 0.07367 * fb;
  const og = -0.10208 * fr + 1.10813 * fg - 0.00605 * fb;
  const ob = -0.00327 * fr - 0.07276 * fg + 1.07602 * fb;
  const clamp = (x: number): number => Math.min(1, Math.max(0, x));
  return [clamp(or), clamp(og), clamp(ob)];
}

const MOON_LIN = hexToLinear(MOON_COLOUR);
const SKY_LIN = hexToLinear(HEMI_SKY_COLOUR);
const GROUND_LIN = hexToLinear(HEMI_GROUND_COLOUR);

/** Surface normals the model covers (Scene_Space: x east, y up, z south toward the camera). */
export const NORMAL_UP: Vec3 = [0, 1, 0];
export const NORMAL_SOUTH: Vec3 = [0, 0, 1];

/** cos of the angle between the key light direction and straight up (0.72). */
export const MOON_COS_UP = KEY_DIR[1];
/** cos between the key light and a south-facing wall (0.60). */
export const KEY_COS_SOUTH = KEY_DIR[2];

/** The wall shader multiplies by 0.75 + 0.25 * max(dot(n, normalize(0.3, 0.6, 0.5)), 0); value for a south wall. */
export const WALL_SHADE_SOUTH_BASE = 0.75 + 0.25 * (0.5 / Math.hypot(0.3, 0.6, 0.5));

/**
 * Wall brightness gain applied to the wall shader's `uWallLight` (Stage 5 gate fix). The measured FC1 (wall over asphalt)
 * was 1.1 at High and 1.8 at Low, below the 2.0 floor; the CPU model said 2.5. This gain lifts the walls only.
 */
export const WALL_GAIN = 1.15;

/** Wall shade for a south wall including `WALL_GAIN` (the shader applies the gain through `uWallLight`). */
export const WALL_SHADE_SOUTH = WALL_SHADE_SOUTH_BASE * WALL_GAIN;

/**
 * Linear radiance leaving a Lambert surface of colour `albedo` (linear) with unit `normal`
 * (default up-facing): key light cosine plus the hemisphere mix for that normal.
 */
export function lambertRadiance(albedo: Vec3, normal: Vec3 = NORMAL_UP): Vec3 {
  const cos = Math.max(0, normal[0] * KEY_DIR[0] + normal[1] * KEY_DIR[1] + normal[2] * KEY_DIR[2]);
  const t = 0.5 + 0.5 * normal[1];
  const irr = (i: 0 | 1 | 2): number =>
    MOON_LIN[i] * MOON_INTENSITY * cos + (GROUND_LIN[i] * (1 - t) + SKY_LIN[i] * t) * HEMI_INTENSITY;
  return [(albedo[0] / Math.PI) * irr(0), (albedo[1] / Math.PI) * irr(1), (albedo[2] / Math.PI) * irr(2)];
}

/** Tone-mapped output colour (linear, 0..1) of a south-facing wall, as the wall shader draws it. */
export function wallOutput(albedo: Vec3): Vec3 {
  const r = lambertRadiance(albedo, NORMAL_SOUTH);
  return acesFilmic([r[0] * WALL_SHADE_SOUTH, r[1] * WALL_SHADE_SOUTH, r[2] * WALL_SHADE_SOUTH]);
}

/** Hue in degrees (0..360) of a linear colour, from its sRGB encoding. 0 for greys. */
export function linearHue(c: Vec3): number {
  const [r, g, b] = [linearToSrgb(c[0]), linearToSrgb(c[1]), linearToSrgb(c[2])];
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  if (d < 1e-6) return 0;
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return (h * 60 + 360) % 360;
}

/** Relative luminance of the tone-mapped output (what WCAG computes from the encoded pixel). */
export function renderedLuminance(radiance: Vec3): number {
  return relativeLuminance(acesFilmic(radiance));
}

/**
 * Rendered Value of a baked environment surface: the vertex colour is `albedo * ao + poolAdd`,
 * then lit, tone mapped and measured. `poolAdd` is a linear RGB triple, or a number for grey.
 */
export function renderedValue(albedoLinear: Vec3, ao: number, poolAdd: Vec3 | number = 0): number {
  const add: Vec3 = typeof poolAdd === "number" ? [poolAdd, poolAdd, poolAdd] : poolAdd;
  const baked: Vec3 = [
    albedoLinear[0] * ao + add[0],
    albedoLinear[1] * ao + add[1],
    albedoLinear[2] * ao + add[2],
  ];
  return renderedLuminance(lambertRadiance(baked));
}
