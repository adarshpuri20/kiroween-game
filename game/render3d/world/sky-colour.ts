// Painted night sky colour (characters-feel-world task 17.4, V.3). The one source of the numbers for the backdrop
// shader (sky-backdrop.ts builds its GLSL from these constants) and a CPU mirror `skyColourAt` that tests and the HUD
// contrast check call. Pure: no Three.js, no I/O, no Math.random. Same (u, v, aspect) gives the same colour.
//
// Screen mapping (decision, recorded here and in tasks.md): u runs 0..1 left to right, v runs 0..1 bottom to top, and
// p = ((u - 0.5) * aspect, v - 0.5) is the same point in units of screen height. The sky is navy overhead (top of the
// screen) and glows violet then magenta toward the BOTTOM edge, centred on the bottom middle and fading faster across
// the width than up the height. Why the bottom: the map sits in the middle of the frame and the tilted camera never
// shows a horizon, so the free sky is the margins. A navy top keeps the HUD rows readable; the glow sits low where only
// the small attribution line lives. A diagonal galaxy band (axis rising to the right at 30 degrees) crosses the frame
// in soft violet, magenta and teal haze. All noise is fixed value noise with a fixed seed offset (watercolour wash,
// not hard bands); nothing moves, so Reduce_Motion needs no switch.
import { hexToLinear } from "../pipeline/shading-model";
import type { Vec3 } from "../visibility";

/** sRGB hex colours of the gradient and the haze. */
export const SKY_ZENITH = "#0a1038";
export const SKY_VIOLET = "#38196a";
export const SKY_MAGENTA = "#7a2a86";
export const HAZE_VIOLET = "#6a3cc4";
export const HAZE_MAGENTA = "#c23fa4";
export const HAZE_TEAL = "#1fa3a8";
/** How strongly the haze adds on top of the gradient (linear), and the band's Gaussian half-width in screen heights. */
export const HAZE_GAIN = 0.42;
export const BAND_SIGMA = 0.13;
export const BAND_CENTRE_OFFSET = 0.05;
export const BAND_ANGLE_DEG = 30;
/** Fixed noise seed offset (added to every noise lookup). */
export const SKY_SEED = { x: 37.2, y: 91.7 } as const;
/** Width factor of the glow ellipse: horizontal distance counts this much, so the glow fades quicker sideways. */
export const GLOW_WIDTH = 0.3;

export const ZENITH_LIN = hexToLinear(SKY_ZENITH);
export const VIOLET_LIN = hexToLinear(SKY_VIOLET);
export const MAGENTA_LIN = hexToLinear(SKY_MAGENTA);
export const HAZE_VIOLET_LIN = hexToLinear(HAZE_VIOLET);
export const HAZE_MAGENTA_LIN = hexToLinear(HAZE_MAGENTA);
export const HAZE_TEAL_LIN = hexToLinear(HAZE_TEAL);

const fract = (x: number): number => x - Math.floor(x);
const smooth = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
const mix3 = (a: Vec3, b: Vec3, t: number): Vec3 => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];

/** Hash without sine (matches the GLSL `hash21`). Returns 0..1. */
export function hash21(x: number, y: number): number {
  let a = fract(x * 0.1031), b = fract(y * 0.1031), c = a;
  const d = a * (b + 33.33) + b * (c + 33.33) + c * (a + 33.33);
  a += d; b += d; c += d;
  return fract((a + b) * c);
}

/** Smooth value noise, 0..1 (matches the GLSL `vnoise`). */
export function vnoise(x: number, y: number): number {
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx0 = x - ix, fy0 = y - iy;
  const fx = fx0 * fx0 * (3 - 2 * fx0), fy = fy0 * fy0 * (3 - 2 * fy0);
  const a = hash21(ix, iy), b = hash21(ix + 1, iy), c = hash21(ix, iy + 1), d = hash21(ix + 1, iy + 1);
  return mix(mix(a, b, fx), mix(c, d, fx), fy);
}

/** Four-octave fractal noise, 0..1 (matches the GLSL `fbm`). */
export function fbm(x: number, y: number): number {
  let v = 0, amp = 0.5;
  for (let i = 0; i < 4; i++) {
    v += amp * vnoise(x + SKY_SEED.x, y + SKY_SEED.y);
    x = x * 2.03 + 17.1; y = y * 2.03 + 17.1;
    amp *= 0.5;
  }
  return v / 0.9375;
}

const AXIS = { c: Math.cos((BAND_ANGLE_DEG * Math.PI) / 180), s: Math.sin((BAND_ANGLE_DEG * Math.PI) / 180) };

/** Galaxy band weight at a screen point: 0..~1.4, peak along the band axis. Exposed for the star density rule (17.5). */
export function bandWeight(u: number, v: number, aspect: number): number {
  const px = (u - 0.5) * aspect, py = v - 0.5;
  let s = (px - 0) * -AXIS.s + (py - BAND_CENTRE_OFFSET) * AXIS.c;
  s += (fbm(px * 2.4 + 11.3, py * 2.4 + 11.3) - 0.5) * 0.22;
  const core = Math.exp(-(s * s) / (2 * BAND_SIGMA * BAND_SIGMA));
  return core * (0.35 + 1.1 * smooth(0.25, 0.8, fbm(px * 4 + 3.7, py * 4 + 3.7)));
}

/** The sky's linear RGB (before tone mapping) at screen point (u, v) of a frame `aspect` = width / height. */
export function skyColourAt(u: number, v: number, aspect: number): Vec3 {
  const px = (u - 0.5) * aspect, py = v - 0.5;
  let g = 1 - smooth(0, 1.05, Math.hypot((u - 0.5) * aspect * GLOW_WIDTH, v));
  g = Math.min(1, Math.max(0, g + (fbm(px * 2 + 5.1, py * 2 + 5.1) - 0.5) * 0.18));
  let base = mix3(ZENITH_LIN, VIOLET_LIN, smooth(0, 0.65, g));
  base = mix3(base, MAGENTA_LIN, smooth(0.55, 1, g) * 0.9);
  const hue = fbm(px * 1.6 + 23.1, py * 1.6 + 23.1);
  let haze = mix3(HAZE_VIOLET_LIN, HAZE_MAGENTA_LIN, smooth(0.3, 0.7, hue));
  haze = mix3(haze, HAZE_TEAL_LIN, smooth(0.52, 0.72, fbm(px * 2.2 + 51.9, py * 2.2 + 51.9)) * 0.85);
  const k = bandWeight(u, v, aspect) * HAZE_GAIN;
  return [base[0] + haze[0] * k, base[1] + haze[1] * k, base[2] + haze[2] * k];
}
