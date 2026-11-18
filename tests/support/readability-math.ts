// Pure maths of the Greyscale_Test (visual-pipeline-characters task 6.4, Requirement 18).
// No scene, no Three.js: ring selection, luminance ratio, the per-pixel luminance of a radiance buffer and the
// three tier-specific contact functions. readability-frame.ts re-exports everything here.
import { BLOB_MAX_ALPHA } from "../../game/render3d/contact-blobs";
import { acesFilmic } from "../../game/render3d/pipeline/shading-model";
import type { QualityTier } from "../../game/render3d/quality/tier-selector";
import { relativeLuminance } from "../../game/render3d/visibility";
import { ID, type Raster } from "./cpu-raster";

/** Luminance_Ratio (Requirement 18.1): `(actor + 0.05) / (ring + 0.05)`. */
export function luminanceRatio(actorMean: number, ringMean: number): number {
  return (actorMean + 0.05) / (ringMean + 0.05);
}

export const RING_INNER = 1.2;
export const RING_OUTER = 2.0;

export type IdBuffer = { width: number; height: number; id: Uint8Array };

export type Ring = {
  /** Pixel indices (y * width + x) of the ground ring. */
  pixels: Int32Array;
  /** On-screen radius `sqrt(area / pi)` of the Actor and its centroid in pixels. */
  radiusPx: number;
  cx: number;
  cy: number;
  /** Number of pixels that carry the Actor's id. */
  actorPixels: number;
};

/**
 * The Ground_Ring of one Actor (Requirement 18.4, 18.5): pixels whose distance from the Actor's centroid lies
 * between 1.2 and 2.0 times its on-screen radius and whose id is `ENV`. Other Actors, pickups, pool decals and
 * sky are left out by the id test. An Actor with no pixels gives an empty ring.
 */
export function groundRing(buf: IdBuffer, actorId: number): Ring {
  const { width, height, id } = buf;
  let n = 0, sx = 0, sy = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (id[y * width + x] !== actorId) continue;
      n++;
      sx += x + 0.5;
      sy += y + 0.5;
    }
  }
  if (n === 0) return { pixels: new Int32Array(0), radiusPx: 0, cx: 0, cy: 0, actorPixels: 0 };
  const cx = sx / n, cy = sy / n, radiusPx = Math.sqrt(n / Math.PI);
  const lo = RING_INNER * radiusPx, hi = RING_OUTER * radiusPx;
  const out: number[] = [];
  const x0 = Math.max(0, Math.floor(cx - hi)), x1 = Math.min(width - 1, Math.ceil(cx + hi));
  const y0 = Math.max(0, Math.floor(cy - hi)), y1 = Math.min(height - 1, Math.ceil(cy + hi));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const p = y * width + x;
      if (id[p] !== ID.ENV) continue;
      const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
      if (d >= lo && d <= hi) out.push(p);
    }
  }
  return { pixels: Int32Array.from(out), radiusPx, cx, cy, actorPixels: n };
}

/** Mean of `lum` over the pixels carrying `id`. NaN when there are none. */
export function meanLuminanceOfId(lum: Float32Array, buf: IdBuffer, id: number): number {
  let s = 0, n = 0;
  for (let p = 0; p < buf.id.length; p++) {
    if (buf.id[p] !== id) continue;
    s += lum[p]!;
    n++;
  }
  return n === 0 ? NaN : s / n;
}

/** Mean of `lum` over listed pixel indices. NaN for an empty list. */
export function meanLuminanceOf(lum: Float32Array, pixels: ArrayLike<number>): number {
  let s = 0;
  for (let i = 0; i < pixels.length; i++) s += lum[pixels[i]!]!;
  return pixels.length === 0 ? NaN : s / pixels.length;
}

/**
 * Relative luminance of every pixel: ACES filmic on the linear radiance, then the WCAG weights. The sRGB encode
 * and decode that a display adds cancel out for a luminance measure, so they are not applied (8-bit rounding is
 * not modelled either).
 */
export function radianceToLuminance(r: Raster): Float32Array {
  const out = new Float32Array(r.width * r.height);
  // Runs of identical colours (sky, flat roofs, clear pixels) are common, so the last result is reused; exact.
  let lr = NaN, lg = NaN, lb = NaN, last = 0;
  for (let p = 0; p < out.length; p++) {
    const cr = r.colour[p * 3]!, cg = r.colour[p * 3 + 1]!, cb = r.colour[p * 3 + 2]!;
    if (cr !== lr || cg !== lg || cb !== lb) {
      last = relativeLuminance(acesFilmic([cr, cg, cb]));
      lr = cr; lg = cg; lb = cb;
    }
    out[p] = last;
  }
  return out;
}

// ---- Tier-specific code (the only tier-specific code of the frame; design.md, Greyscale readability test). ----

/** GTAO radius cap (Requirement 5.2) and the strongest darkening: the blend intensity is 0.85 (pipeline.ts). */
export const GTAO_RADIUS_M = 4;
export const GTAO_MAX_DARKENING = 0.85;

/**
 * High tier: multiplier on the ground luminance at `distance` metres from the footprint edge of an Actor or a
 * pumpkin. 1 at and beyond the 4 m radius, falling linearly (distance exponent 1) to `1 - 0.85` at contact.
 */
export function gtaoContactFactor(distance: number): number {
  if (!Number.isFinite(distance) || distance >= GTAO_RADIUS_M) return 1;
  const d = Math.max(0, distance);
  return 1 - GTAO_MAX_DARKENING * (1 - d / GTAO_RADIUS_M);
}

/** The blob alpha at `distance` metres from the blob centre, mirroring `createBlobTexture` (smoothstep, 0.55 max). */
function blobAlpha(distance: number, diameter: number): number {
  const radius = diameter / 2;
  if (!(radius > 0)) return 0;
  const d = Math.min(1, Math.max(0, distance) / radius);
  const f = (1 - d) * (1 - d) * (3 - 2 * (1 - d));
  return BLOB_MAX_ALPHA * f;
}

/** Medium tier: multiplier of a black contact blob of `diameter` metres at `distance` metres from its centre. */
export function mediumContactFactor(distance: number, diameter: number): number {
  return 1 - blobAlpha(distance, diameter);
}

/** Low tier: the same blob, with no bloom and no SMAA; neither changes a ring mean, so the factor is the same. */
export function lowContactFactor(distance: number, diameter: number): number {
  return 1 - blobAlpha(distance, diameter);
}

/**
 * Multiplier for one ground pixel and one contact source. `edgeDistance` is the distance from the source footprint
 * edge (used by High), `centreDistance` from the centre (used by the blobs of Medium and Low).
 */
export function contactFactor(
  tier: QualityTier, edgeDistance: number, centreDistance: number, blobDiameter: number,
): number {
  if (tier === "high") return gtaoContactFactor(edgeDistance);
  return tier === "medium"
    ? mediumContactFactor(centreDistance, blobDiameter)
    : lowContactFactor(centreDistance, blobDiameter);
}
