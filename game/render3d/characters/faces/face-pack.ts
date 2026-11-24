// Face atlas packing logic (task 9.1, Requirement 32.2). Pure: the draw plan, edge bleed, frightened derivation,
// per-cell statistics and gain, all on RGBA arrays. No canvas, no DOM.

import { palette } from "../../../render/palette";
import { CELL_SIZE, FACE_ACTORS, USED_CELLS, artRect, cellIndex, type Rect } from "./face-layout";
import { hexToRgb } from "./vector-face";

/** Which source images loaded. Keys are `wolfy` and `wolfy_frightened`; a value is the source handle. */
export type FaceAvailability = Readonly<Record<string, boolean | undefined>>;

export type PackKind = "image" | "derived" | "vector";
export type PackEntry = {
  cell: number;
  actorIndex: number;
  variant: 0 | 1;
  kind: PackKind;
  /** Source key for an image cell (`wolfy`, `wolfy_frightened`); the normal cell's key for a derived cell. */
  source: string | null;
  /** Where the art goes: the cell minus its margin. */
  rect: Rect;
};

export const sourceKey = (actor: string, variant: 0 | 1): string => (variant === 1 ? `${actor}_frightened` : actor);

/**
 * The ordered draw plan for the ten used cells (cell 0 to 9). A normal cell is an image when its source loaded and a
 * vector face otherwise. A frightened cell is its own image, else derived from the normal image, else a vector face.
 */
export function planPack(available: FaceAvailability): PackEntry[] {
  const plan: PackEntry[] = [];
  FACE_ACTORS.forEach((actor, actorIndex) => {
    for (const variant of [0, 1] as const) {
      const cell = cellIndex(actorIndex, variant);
      const own = sourceKey(actor, variant);
      let kind: PackKind = "vector";
      let source: string | null = null;
      if (available[own] === true) {
        kind = "image";
        source = own;
      } else if (variant === 1 && available[actor] === true) {
        kind = "derived";
        source = actor;
      }
      plan.push({ cell, actorIndex, variant, kind, source, rect: artRect(cell) });
    }
  });
  return plan;
}

// ---------------------------------------------------------------------------------------------------------------
// Pixel helpers

const SRGB_TO_LINEAR: Float32Array = (() => {
  const t = new Float32Array(256);
  for (let i = 0; i < 256; i++) {
    const c = i / 255;
    t[i] = c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }
  return t;
})();

/** Linear luminance of an sRGB byte triple, 0 to 1. */
export function linearLuminance(r: number, g: number, b: number): number {
  return 0.2126 * (SRGB_TO_LINEAR[r] ?? 0) + 0.7152 * (SRGB_TO_LINEAR[g] ?? 0) + 0.0722 * (SRGB_TO_LINEAR[b] ?? 0);
}

/** True for the glowing lime of the painted eyes (and of the vector fallback eyes). */
export function isLime(r: number, g: number, b: number): boolean {
  return g >= 200 && r >= 100 && r <= 215 && b <= 110 && g - r >= 30;
}

/**
 * Edge-colour bleed: every fully transparent texel within `radius` texels of an opaque one takes that texel's colour
 * (alpha stays 0), so linear filtering and mipmaps never blend the art with black. Works in place on a w x h RGBA array.
 */
export function bleedEdges(data: Uint8ClampedArray, w: number, h: number, radius = 4): void {
  // `has` marks texels that carry a colour: opaque ones, then the ones filled by an earlier pass.
  let has = new Uint8Array(w * h);
  for (let p = 0; p < w * h; p++) has[p] = (data[p * 4 + 3] ?? 0) !== 0 ? 1 : 0;
  for (let pass = 0; pass < radius; pass++) {
    const next = has.slice();
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const p = y * w + x;
        if (has[p] === 1) continue;
        // Fixed neighbour order, so the result is deterministic; the first neighbour with colour wins.
        for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]] as const) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= w || ny >= h || has[ny * w + nx] !== 1) continue;
          const j = (ny * w + nx) * 4;
          data[p * 4] = data[j] ?? 0;
          data[p * 4 + 1] = data[j + 1] ?? 0;
          data[p * 4 + 2] = data[j + 2] ?? 0;
          next[p] = 1;
          break;
        }
      }
    }
    has = next;
  }
}

/** Source-over composite of `top` onto `base` (same size RGBA, straight alpha), returning a new array. */
export function compositeOver(base: Uint8ClampedArray, top: Uint8ClampedArray): Uint8ClampedArray {
  const out = new Uint8ClampedArray(base.length);
  for (let i = 0; i < base.length; i += 4) {
    const ta = (top[i + 3] ?? 0) / 255;
    const ba = (base[i + 3] ?? 0) / 255;
    const oa = ta + ba * (1 - ta);
    if (oa === 0) continue;
    for (let c = 0; c < 3; c++) out[i + c] = Math.round(((top[i + c] ?? 0) * ta + (base[i + c] ?? 0) * ba * (1 - ta)) / oa);
    out[i + 3] = Math.round(oa * 255);
  }
  return out;
}

/** Dark end of the frightened ramp, as a fraction of the pale-cyan colour. */
const RAMP_DARK_FRACTION = 0.35;
/** Luminance at which the ramp reaches the pale-cyan colour itself. */
const RAMP_MID_AT = 0.6;

/**
 * Frightened face derived from a normal face: the perceptual luminance of each texel (square root of the linear value)
 * is mapped onto a ramp from dark teal, through the pale-cyan frightened colour (`palette.frightenedWolfy`), to a
 * lighter tint. Alpha and fully transparent texels are kept. The eyes and mouth are drawn over it by the caller.
 */
export function deriveFrightened(src: Uint8ClampedArray): Uint8ClampedArray {
  const mid = hexToRgb(palette.frightenedWolfy);
  const out = new Uint8ClampedArray(src.length);
  for (let i = 0; i < src.length; i += 4) {
    const a = src[i + 3] ?? 0;
    if (a === 0) continue;
    const l = Math.min(1, Math.sqrt(linearLuminance(src[i] ?? 0, src[i + 1] ?? 0, src[i + 2] ?? 0)));
    for (let c = 0; c < 3; c++) {
      const m = mid[c] ?? 0;
      const lo = m * RAMP_DARK_FRACTION;
      const hi = m + (255 - m) * 0.5;
      out[i + c] = Math.round(l < RAMP_MID_AT ? lo + (m - lo) * (l / RAMP_MID_AT) : m + (hi - m) * ((l - RAMP_MID_AT) / (1 - RAMP_MID_AT)));
    }
    out[i + 3] = a;
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------------------
// Per-cell statistics

export type EyePoint = { x: number; y: number };
export type CellStats = {
  /** Mean linear luminance of the opaque texels (alpha >= 128); 0 for an empty cell. */
  meanLum: number;
  /** Centroids of the lime texels, in 0..1 cell coordinates (y down), at most two (left, then right). */
  eyes: EyePoint[];
};

/** Statistics of one cell's RGBA pixels (CELL_SIZE x CELL_SIZE). */
export function cellStats(data: Uint8ClampedArray, size: number = CELL_SIZE): CellStats {
  let sum = 0;
  let n = 0;
  const lime: [number, number][] = [];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      if ((data[i + 3] ?? 0) < 128) continue;
      const r = data[i] ?? 0;
      const g = data[i + 1] ?? 0;
      const b = data[i + 2] ?? 0;
      sum += linearLuminance(r, g, b);
      n++;
      if (isLime(r, g, b)) lime.push([x, y]);
    }
  }
  const half = size / 2;
  const eyes: EyePoint[] = [];
  for (const side of [0, 1]) {
    const pts = lime.filter(([x]) => (side === 0 ? x < half : x >= half));
    if (pts.length === 0) continue;
    const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length;
    const cy = pts.reduce((s, p) => s + p[1], 0) / pts.length;
    eyes.push({ x: (cx + 0.5) / size, y: (cy + 0.5) / size });
  }
  return { meanLum: n === 0 ? 0 : sum / n, eyes };
}

/** Target mean linear luminance a face is lifted or dimmed toward. */
export const FACE_LUM_TARGET = 0.2;
export const FACE_GAIN_MIN = 0.8;
export const FACE_GAIN_MAX = 1.9; // task 15.10 (was 1.5): Wolfy's and Franky's faces reach the 0.2 target

/** Per-cell brightness gain from `meanLum`: dark faces are lifted, bright ones dimmed, within 0.8 to 1.9. */
export function faceGain(meanLum: number): number {
  if (!(meanLum > 0)) return 1;
  return Math.max(FACE_GAIN_MIN, Math.min(FACE_GAIN_MAX, FACE_LUM_TARGET / meanLum));
}

/** Number of cells the plan covers. */
export const PLAN_LENGTH = USED_CELLS;
