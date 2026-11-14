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
  MOON_COLOUR,
  MOON_INTENSITY,
  MOON_POSITION,
} from "../lighting";
import { relativeLuminance, type Vec3 } from "../visibility";

/** Rendered luminance the street must not exceed (Requirement 8.6, 9.10). */
export const ASPHALT_RENDERED_MAX_LUM = 0.035;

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

/** cos of the angle between the moon direction and straight up: 190 / 391.7. */
export const MOON_COS_UP =
  MOON_POSITION.y / Math.hypot(MOON_POSITION.x, MOON_POSITION.y, MOON_POSITION.z);

/** Linear radiance leaving an up-facing Lambert surface of colour `albedo` (linear). */
export function lambertRadiance(albedo: Vec3): Vec3 {
  const irr = (i: 0 | 1 | 2): number => MOON_LIN[i] * MOON_INTENSITY * MOON_COS_UP + SKY_LIN[i] * HEMI_INTENSITY;
  return [(albedo[0] / Math.PI) * irr(0), (albedo[1] / Math.PI) * irr(1), (albedo[2] / Math.PI) * irr(2)];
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
