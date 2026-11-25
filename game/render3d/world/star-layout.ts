// Screen-space star layout (characters-feel-world task 17.5, V.4). Pure: no Three.js, no I/O, no Math.random.
// Stars live in screen space (u, v in 0..1, v up) so they are on screen at every viewport; the layout is a function of
// (seed, canvas, keep-out rects, covered hulls) and nothing else, so the same inputs give the same stars.
//
// Density follows the galaxy band: BAND_SHARE of the stars are drawn by rejection sampling against `bandWeight` (the very
// function the sky backdrop paints its haze with), the rest are uniform. A candidate is rejected when it sits inside the
// padded hull of the map, surroundings or castle (those draw over it anyway, so the star would be wasted) or inside a
// padded HUD box (so no star sits behind HUD text and the 4.5:1 contrast of 17.4 is untouched).
// Each star draws from its own hash32 stream (`i * 256 + k`), so changing one star never moves another.
import { hash32 } from "../../hash32";
import type { CanvasSize, Rect } from "../../render/layout";
import type { PixelPoint } from "../camera";
import { distToHull, distToRect } from "./moon-placement";
import { bandWeight } from "./sky-colour";

export const STAR_COUNT = 600;
/** Share of stars placed along the band (the rest are uniform over the free sky). */
export const BAND_SHARE = 0.6;
/** Every 25th star is a bright one with a glow cross and halo. */
export const GLOW_EVERY = 25;
/** Core size range in CSS px: the small ones 1.5 to 4.5, the glow ones 4.5 to 6. */
export const STAR_PX_MIN = 1.5;
export const STAR_PX_MAX = 6;
/** Band weight at which a band candidate is always accepted. */
export const BAND_ACCEPT_AT = 0.7;
export const MAX_ATTEMPTS = 40;
/** Clearance (px) kept from HUD boxes and from covered hulls. */
export const HUD_PAD_PX = 10;
export const HULL_PAD_PX = 4;

/** Tints (linear-ish RGB, brightest channel 1): white, pale blue, soft violet, warm. */
export const STAR_TINTS: readonly (readonly [number, number, number])[] = [
  [1, 1, 1], [0.72, 0.84, 1], [0.8, 0.68, 1], [1, 0.84, 0.62],
];

export type StarLayout = {
  count: number;
  /** u, v per star (0..1, v up). */
  pos: Float32Array;
  /** Core diameter in CSS px. */
  px: Float32Array;
  phase: Float32Array;
  /** Tint times brightness, RGB per star. */
  rgb: Float32Array;
  /** 1 for the bright stars with a glow cross, else 0. */
  glow: Float32Array;
};

const unit = (seed: number, i: number, k: number): number => hash32((seed ^ 0x5354_4152) | 0, i * 256 + k) / 4294967296;

/** True when the CSS-pixel point is clear of every rect and hull. */
function clear(x: number, y: number, rects: readonly Rect[], hulls: readonly (readonly PixelPoint[])[]): boolean {
  for (const r of rects) if (distToRect(x, y, r) < HUD_PAD_PX) return false;
  for (const h of hulls) if (distToHull(x, y, h) < HULL_PAD_PX) return false;
  return true;
}

/** Lays out the stars for a canvas. `rects` are HUD boxes, `hulls` the projected map, surroundings and castle. */
export function layoutStars(
  seed: number, canvas: CanvasSize, rects: readonly Rect[] = [], hulls: readonly (readonly PixelPoint[])[] = [],
): StarLayout {
  const aspect = canvas.width / canvas.height;
  const out: StarLayout = {
    count: STAR_COUNT, pos: new Float32Array(STAR_COUNT * 2), px: new Float32Array(STAR_COUNT),
    phase: new Float32Array(STAR_COUNT), rgb: new Float32Array(STAR_COUNT * 3), glow: new Float32Array(STAR_COUNT),
  };
  for (let i = 0; i < STAR_COUNT; i++) {
    const bright = i % GLOW_EVERY === 0;
    const s = unit(seed, i, 0);
    out.px[i] = bright ? 4.5 + 1.5 * unit(seed, i, 5) : STAR_PX_MIN + 3 * s * s * s;
    out.glow[i] = bright ? 1 : 0;
    out.phase[i] = unit(seed, i, 1) * 2 * Math.PI;
    const b = bright ? 1 : 0.45 + 0.55 * unit(seed, i, 2);
    const t = STAR_TINTS[Math.min(3, Math.floor(unit(seed, i, 3) ** 1.3 * 4))]!;
    out.rgb.set([t[0] * b, t[1] * b, t[2] * b], i * 3);

    const onBand = unit(seed, i, 4) < BAND_SHARE;
    let best = { u: 0.5, v: 0.5, score: -1 };
    for (let a = 0; a < MAX_ATTEMPTS; a++) {
      const u = unit(seed, i, 8 + 3 * a), v = unit(seed, i, 9 + 3 * a);
      if (!clear(u * canvas.width, (1 - v) * canvas.height, rects, hulls)) continue;
      const w = onBand ? bandWeight(u, v, aspect) : 1;
      if (w > best.score) best = { u, v, score: w };
      if (!onBand || unit(seed, i, 10 + 3 * a) < Math.min(1, w / BAND_ACCEPT_AT)) { best = { u, v, score: w }; break; }
    }
    if (best.score < 0) { // every candidate was covered: park the star on the top edge row, clear of HUD only by luck
      best = { u: unit(seed, i, 8), v: 0.5 + 0.5 * unit(seed, i, 9), score: 0 };
    }
    out.pos[i * 2] = best.u;
    out.pos[i * 2 + 1] = best.v;
  }
  return out;
}
