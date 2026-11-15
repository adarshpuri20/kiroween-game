/**
 * Lit-window table (visual-city-shape task 8.3, Requirements 5.2 to 5.4, 5.7, 11.2).
 * Pure and deterministic: no Three.js, no Math.random (flags come from hash32 and mulberry32).
 * The flags live in an R8 data texture read by the wall shader through `aWin = (offset, bays, floors)`.
 * At the Low tier no table is created and every window is drawn dark.
 */
import { hash32, mulberry32 } from "../prng";
import type { QualityTier } from "../quality/tier-selector";

/** Metres per window bay along a wall (task 5.5 C2: was 2; with the floor height, half the density at 2x the window area). */
export const BAY_WIDTH = 4.5; // pre-10.1 fix: was 3
/** Metres per floor (pre-10.1 fix: was 4; before that 3). */
export const FLOOR_HEIGHT = 5;
/** Lit share of a building's windows lies in [MIN_LIT_SHARE, MAX_LIT_SHARE) (pre-10.1 fix: was 0.25 to 0.35). */
export const MIN_LIT_SHARE = 0.15;
export const MAX_LIT_SHARE = 0.2;
/** A lit window's table byte is LIT_BASE + hash % LIT_SPREAD, in 128..255; the shader maps it to a brightness. */
export const LIT_BASE = 128;
export const LIT_SPREAD = 128;
/** Buildings with a footprint under this area (m²) have no lit windows. */
export const MIN_LIT_AREA_M2 = 40;
/** Table width in texels and the largest window count (1024 x 1024). */
export const TABLE_WIDTH = 1024;
export const MAX_WINDOWS = 1024 * 1024;
/** Lit window colour is multiplied by this in the bloom-only render; everything else is black. */
export const WINDOW_BLOOM_GAIN = 0.5;
const WINDOW_SALT = 0x57494e44;
const BRIGHT_SALT = 0x42524954; // "BRIT"

export type SegmentInfo = {
  readonly buildingId: number;
  /** Wall length in metres (0 for chamfer quads). */
  readonly length: number;
  readonly height: number;
  /** Footprint area of the building in m². */
  readonly area: number;
};

export type WindowTable = {
  /** One byte per window: 128..255 lit (the value sets its brightness), 0 dark. Padded to `width * height`. */
  flags: Uint8Array;
  /** Three ints per segment: offset, bays, floors. Segments with no windows have bays 0. */
  segments: Int32Array;
  width: number;
  height: number;
  litCount: number;
  windowCount: number;
};

/** Window grid of one segment: a segment shorter than one bay has none. */
export function segmentGrid(s: SegmentInfo): { bays: number; floors: number } {
  const bays = Math.floor(s.length / BAY_WIDTH);
  const floors = Math.floor(s.height / FLOOR_HEIGHT);
  return bays > 0 && floors > 0 ? { bays, floors } : { bays: 0, floors: 0 };
}

/** Hash threshold that lights a share in [0.15, 0.45) of `count` windows; -1 lights none. */
export function litThresholdFor(windowSeed: number, count: number): number {
  if (count === 0) return -1;
  const share = MIN_LIT_SHARE + (MAX_LIT_SHARE - MIN_LIT_SHARE) * mulberry32(windowSeed)();
  const lo = Math.ceil(MIN_LIT_SHARE * count);
  const hi = Math.max(lo, Math.floor(MAX_LIT_SHARE * count));
  const lit = Math.min(hi, Math.max(lo, Math.round(share * count)));
  const hashes = new Array<number>(count);
  for (let k = 0; k < count; k++) hashes[k] = hash32(windowSeed, k);
  hashes.sort((a, b) => a - b);
  return hashes[lit - 1] as number;
}

/** Builds the table for every segment, in order. Windows beyond the 1M cap stay dark. */
export function buildWindowTable(segs: readonly SegmentInfo[], seed: number): WindowTable {
  const grids = segs.map(segmentGrid);
  const perBuilding = new Map<number, number>();
  segs.forEach((s, i) => {
    const g = grids[i] as { bays: number; floors: number };
    perBuilding.set(s.buildingId, (perBuilding.get(s.buildingId) ?? 0) + g.bays * g.floors);
  });
  const seeds = new Map<number, number>();
  const thresholds = new Map<number, number>();
  const areas = new Map<number, number>();
  for (const s of segs) areas.set(s.buildingId, s.area);
  for (const [id, count] of perBuilding) {
    const windowSeed = hash32(seed ^ WINDOW_SALT, id);
    seeds.set(id, windowSeed);
    thresholds.set(id, (areas.get(id) as number) < MIN_LIT_AREA_M2 ? -1 : litThresholdFor(windowSeed, count));
  }
  const flags: number[] = [];
  const out = new Int32Array(segs.length * 3);
  const local = new Map<number, number>();
  let offset = 0;
  let lit = 0;
  segs.forEach((s, i) => {
    const g = grids[i] as { bays: number; floors: number };
    const n = g.bays * g.floors;
    if (n === 0 || offset + n > MAX_WINDOWS) return; // entry stays 0,0,0
    out[i * 3] = offset;
    out[i * 3 + 1] = g.bays;
    out[i * 3 + 2] = g.floors;
    const threshold = thresholds.get(s.buildingId) as number;
    const windowSeed = seeds.get(s.buildingId) as number;
    let k = local.get(s.buildingId) ?? 0;
    for (let w = 0; w < n; w++, k++) {
      const on = hash32(windowSeed, k) <= threshold;
      flags.push(on ? LIT_BASE + (hash32(windowSeed ^ BRIGHT_SALT, k) % LIT_SPREAD) : 0);
      if (on) lit++;
    }
    local.set(s.buildingId, k);
    offset += n;
  });
  const height = Math.max(1, Math.ceil(offset / TABLE_WIDTH));
  const padded = new Uint8Array(TABLE_WIDTH * height);
  padded.set(flags);
  return { flags: padded, segments: out, width: TABLE_WIDTH, height, litCount: lit, windowCount: offset };
}

/** The table for a tier: `null` at Low (no texture, all windows dark). */
export function createWindowTable(tier: QualityTier, segs: readonly SegmentInfo[], seed: number): WindowTable | null {
  return tier === "low" ? null : buildWindowTable(segs, seed);
}

/** Per-vertex `aWin` values (offset, bays, floors) from the table and `WallBuffers.vertexSegment`. All zero when `table` is null. */
export function windowAttribute(table: WindowTable | null, vertexSegment: Uint32Array): Float32Array {
  const out = new Float32Array(vertexSegment.length * 3);
  if (!table) return out;
  for (let v = 0; v < vertexSegment.length; v++) {
    const s = (vertexSegment[v] as number) * 3;
    out[v * 3] = table.segments[s] as number;
    out[v * 3 + 1] = table.segments[s + 1] as number;
    out[v * 3 + 2] = table.segments[s + 2] as number;
  }
  return out;
}

/** TS mirror of the shader lookup: is the window at metres (u, v) on a segment lit? */
export function windowLitAtTable(table: WindowTable, win: readonly [number, number, number], u: number, v: number): boolean {
  const [offset, bays, floors] = win;
  const bay = Math.floor(u / BAY_WIDTH);
  const fl = Math.floor(v / FLOOR_HEIGHT);
  if (bays === 0 || bay < 0 || bay >= bays || fl < 0 || fl >= floors) return false;
  return (table.flags[offset + fl * bays + bay] as number) > 127;
}
