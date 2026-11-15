// Pure facade data: wall material per building, wall pattern multiplier (TS mirror of the shader), window tint.
// All values come from hash32 of the Seed; no Math.random. The shader (task 8.2) reads the same constants.
import { hash32 } from "../prng";

export type FacadeKind = "brick" | "stucco" | "stone";

export const FACADE_KINDS: readonly FacadeKind[] = ["brick", "stucco", "stone"];

/** Share of buildings per material, in percent: brick 40, stucco 35, stone 25. */
export const BRICK_PERCENT = 40;
export const STUCCO_PERCENT = 35;

export const PATTERN_MIN = 0.82;
export const PATTERN_MAX = 1.12;

/**
 * Coarse running bond readable at play zoom (0.3 to 0.5 m per pixel), pre-10.1 fix:
 * brick blocks 2 m by 1 m (was 0.9 by 0.45), mortar 10% (was 8%), block tone +/-10% (was 3%).
 */
export const BRICK_W = 2;
export const BRICK_H = 1;
export const BRICK_MORTAR = 0.1;
export const BRICK_TONE = 0.1;
/** Ashlar blocks 3 m by 1.5 m (was 1.5 by 0.75), mortar 6%, block tone +/-10% (was 4%). */
export const STONE_W = 3;
export const STONE_H = 1.5;
export const STONE_MORTAR = 0.06;
export const STONE_TONE = 0.1;
/** Mortar brightness relative to the block face (was 0.84). */
export const MORTAR_VALUE = 0.88;
/** The pattern fades to flat when one course is thinner than FADE_START_PX pixels, fully flat at FADE_END_PX. */
export const FADE_START_PX = 2;
export const FADE_END_PX = 1;
/** Stucco: two octaves of hash noise, amplitude 0.05. */
export const STUCCO_AMPLITUDE = 0.05;

const STUCCO_TILE_M = 4;
const MEAN_GRID = 96;

/** Window tint bounds: plus or minus this much on each channel. */
export const TINT_RG = 0.08;
export const TINT_B = 0.12;

/** Material of building `index`: brick 40%, stucco 35%, stone 25%. */
export function facadeKindFor(seed: number, index: number): FacadeKind {
  const r = hash32(seed ^ 0x6facade, index) % 100;
  if (r < BRICK_PERCENT) return "brick";
  if (r < BRICK_PERCENT + STUCCO_PERCENT) return "stucco";
  return "stone";
}

/** Period of the pattern in metres (u, v). The multiplier repeats with this tile. */
export function patternTile(kind: FacadeKind): { u: number; v: number } {
  if (kind === "brick") return { u: BRICK_W, v: BRICK_H * 2 };
  if (kind === "stone") return { u: STONE_W, v: STONE_H * 2 };
  return { u: STUCCO_TILE_M, v: STUCCO_TILE_M };
}

function wrap(x: number, p: number): number {
  return x - Math.floor(x / p) * p;
}

/**
 * TS mirror of the shader's distance fade: 1 while a course is at least FADE_START_PX pixels thick,
 * 0 at FADE_END_PX or thinner. `course` and `fw` (metres per pixel) share a unit.
 */
export function detailFade(course: number, fw: number): number {
  const lo = course / FADE_START_PX;
  const hi = course / FADE_END_PX;
  const t = Math.min(1, Math.max(0, (fw - lo) / (hi - lo)));
  return 1 - t * t * (3 - 2 * t);
}

/** Bricks and ashlar share one running-bond form: face 1 inside a block, mortar lower, block tone per cell. */
function bond(u: number, v: number, w: number, h: number, mortar: number, tone: number): number {
  const row = Math.floor(v / h);
  const shifted = u + (row & 1 ? w / 2 : 0);
  const col = Math.floor(shifted / w);
  const fu = shifted / w - col;
  const fv = v / h - row;
  const edge = mortar / 2;
  const inMortar = fu < edge || fu > 1 - edge || fv < edge || fv > 1 - edge;
  if (inMortar) return MORTAR_VALUE;
  const cell = hash32(wrap(row, 2) + 1, wrap(col, 2) + 7) / 4294967296;
  return 1 + tone * (2 * cell - 1);
}

function noise(u: number, v: number, cells: number, salt: number): number {
  const x = (wrap(u, STUCCO_TILE_M) / STUCCO_TILE_M) * cells;
  const y = (wrap(v, STUCCO_TILE_M) / STUCCO_TILE_M) * cells;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const at = (i: number, j: number) => hash32(salt + (i % cells), j % cells) / 4294967296;
  const a = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * sx;
  const b = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * sx;
  return a + (b - a) * sy;
}

function rawPattern(kind: FacadeKind, u: number, v: number): number {
  if (kind === "brick") return bond(u, v, BRICK_W, BRICK_H, BRICK_MORTAR, BRICK_TONE);
  if (kind === "stone") return bond(u, v, STONE_W, STONE_H, STONE_MORTAR, STONE_TONE);
  const n = 0.65 * noise(u, v, 4, 11) + 0.35 * noise(u, v, 8, 29);
  return 1 + STUCCO_AMPLITUDE * (2 * n - 1);
}

const scaleCache = new Map<FacadeKind, number>();

/** 1 / (mean of the raw pattern over one tile), so the multiplier has mean 1. Computed once per kind. */
export function patternMeanScale(kind: FacadeKind): number {
  let s = scaleCache.get(kind);
  if (s !== undefined) return s;
  const t = patternTile(kind);
  let sum = 0;
  for (let j = 0; j < MEAN_GRID; j++) {
    for (let i = 0; i < MEAN_GRID; i++) {
      sum += rawPattern(kind, ((i + 0.5) / MEAN_GRID) * t.u, ((j + 0.5) / MEAN_GRID) * t.v);
    }
  }
  s = MEAN_GRID * MEAN_GRID / sum;
  scaleCache.set(kind, s);
  return s;
}

/** Brightness multiplier at wall position (u, v) in metres. In [0.82, 1.12], mean 1 over a tile. */
export function patternMultiplier(kind: FacadeKind, u: number, v: number): number {
  const m = rawPattern(kind, u, v) * patternMeanScale(kind);
  return Math.min(PATTERN_MAX, Math.max(PATTERN_MIN, m));
}

/** Warm window tint for one window: red and green within 8%, blue within 12%, with r >= g >= b. */
export function windowTint(seed: number, windowIndex: number): [number, number, number] {
  const h = hash32(seed, windowIndex);
  const r = 1 + TINT_RG * (2 * ((h & 0x3ff) / 1023) - 1);
  const g0 = 1 + TINT_RG * (2 * (((h >>> 10) & 0x3ff) / 1023) - 1);
  const b0 = 1 + TINT_B * (2 * (((h >>> 20) & 0x3ff) / 1023) - 1);
  const g = Math.min(g0, r);
  return [r, g, Math.min(b0, g)];
}
