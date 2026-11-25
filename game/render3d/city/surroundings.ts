/**
 * City surroundings (characters-feel-world task 5.1, W.1). A ring of coarse dark box-buildings, a ring road and four
 * spur roads around the slab, out to about 60 m past its bounding box on all four sides. Pure and deterministic: every
 * size comes from `hash32(seed, i)`; no Math.random. Output is one `BufferGeometry` with the roof mesh's attributes, so it
 * merges into the `roofs` mesh (no extra draw call, MAIN layer only, receives shadows, never casts them).
 *
 * Lies entirely outside the slab bounding box (the nearest road edge is `ROAD_INNER_M` away, the nearest building
 * `ROW0_OFFSET_M`), and no taller than `SURROUND_MAX_HEIGHT_M`, so no street, junction or treat is hidden from the
 * tilted camera and the castle (at least 69 m up) is never touched. Not part of the camera fit points.
 */
import type { BufferGeometry } from "three";
import { hash32 } from "../prng";
import type { QualityTier } from "../quality/tier-selector";
import { roofGeometry } from "../scene-geometry";
import type { SlabBox } from "../shadow/shadow-config";
import type { RoofBuffers } from "./roof";

/** Triangle caps (design Property 8: 8,000 at High; Medium 3,000). */
export const SURROUND_BUDGET: Readonly<Record<QualityTier, number>> = { high: 8000, medium: 3000, low: 0 };
/** Distance from the slab box to the nearest and farthest road edge of the ring road. */
export const ROAD_INNER_M = 14;
export const ROAD_OUTER_M = 22;
export const SPUR_WIDTH_M = 8;
/** How far the surroundings reach past the slab box. */
export const SURROUND_REACH_M = 60;
/** Offsets (from the slab box) of the two building rows. */
export const ROW0_OFFSET_M = 26;
export const ROW1_OFFSET_M = 46;
export const SURROUND_MAX_HEIGHT_M = 14;
const ROAD_Y = 0.03;
const BOX_TRIANGLES = 10; // top and four sides, no bottom
const ROAD_COLOUR: readonly [number, number, number] = [0.07, 0.07, 0.085];
const BUILDING_COLOURS: readonly (readonly [number, number, number])[] = [
  [0.1, 0.095, 0.125], [0.115, 0.1, 0.12], [0.09, 0.1, 0.125], [0.105, 0.105, 0.115],
];

type Acc = { pos: number[]; nor: number[]; col: number[]; uv: number[]; idx: number[] };
type P = readonly [number, number, number];

/** One quad, wound so its front faces `n` (points are corrected by the cross product, whatever order is given). */
function quad(a: Acc, p: readonly [P, P, P, P], n: P, rgb: readonly [number, number, number]): void {
  const e1 = [p[1][0] - p[0][0], p[1][1] - p[0][1], p[1][2] - p[0][2]];
  const e2 = [p[2][0] - p[0][0], p[2][1] - p[0][1], p[2][2] - p[0][2]];
  const c = [e1[1]! * e2[2]! - e1[2]! * e2[1]!, e1[2]! * e2[0]! - e1[0]! * e2[2]!, e1[0]! * e2[1]! - e1[1]! * e2[0]!];
  const ordered = c[0]! * n[0] + c[1]! * n[1] + c[2]! * n[2] >= 0 ? p : ([p[0], p[3], p[2], p[1]] as const);
  const first = a.pos.length / 3;
  for (const v of ordered) {
    a.pos.push(v[0], v[1], v[2]);
    a.nor.push(n[0], n[1], n[2]);
    a.col.push(rgb[0], rgb[1], rgb[2]);
    a.uv.push(v[0] / 2, v[2] / 2);
  }
  a.idx.push(first, first + 1, first + 2, first, first + 2, first + 3);
}

/** A flat road rectangle on the ground. */
function road(a: Acc, x0: number, x1: number, z0: number, z1: number): void {
  quad(a, [[x0, ROAD_Y, z0], [x1, ROAD_Y, z0], [x1, ROAD_Y, z1], [x0, ROAD_Y, z1]], [0, 1, 0], ROAD_COLOUR);
}

/** A box from the ground to `h`, five faces. */
function box(a: Acc, x0: number, x1: number, z0: number, z1: number, h: number, rgb: readonly [number, number, number]): void {
  quad(a, [[x0, h, z0], [x1, h, z0], [x1, h, z1], [x0, h, z1]], [0, 1, 0], rgb);
  const side = (p: readonly [P, P, P, P], n: P): void => quad(a, p, n, rgb.map((v) => v * 0.8) as unknown as [number, number, number]);
  side([[x0, 0, z0], [x1, 0, z0], [x1, h, z0], [x0, h, z0]], [0, 0, -1]);
  side([[x0, 0, z1], [x1, 0, z1], [x1, h, z1], [x0, h, z1]], [0, 0, 1]);
  side([[x0, 0, z0], [x0, 0, z1], [x0, h, z1], [x0, h, z0]], [-1, 0, 0]);
  side([[x1, 0, z0], [x1, 0, z1], [x1, h, z1], [x1, h, z0]], [1, 0, 0]);
}

type Side = "north" | "south" | "west" | "east";
type Slot = { side: Side; row: 0 | 1; along: number; mid: number };

/** The centre of every building slot at `pitch`, in a fixed order (north, south, west, east; row 0 then 1). */
function slots(b: SlabBox, rows: number, pitch: number): Slot[] {
  const out: Slot[] = [];
  const midX = (b.minX + b.maxX) / 2;
  const midZ = (b.minZ + b.maxZ) / 2;
  const reach = SURROUND_REACH_M;
  const spans: Record<Side, readonly [number, number, number]> = {
    north: [b.minX - reach, b.maxX + reach, midX], south: [b.minX - reach, b.maxX + reach, midX],
    west: [b.minZ, b.maxZ, midZ], east: [b.minZ, b.maxZ, midZ],
  };
  for (const side of ["north", "south", "west", "east"] as const) {
    const [lo, hi, mid] = spans[side];
    const n = Math.max(1, Math.floor((hi - lo) / pitch));
    for (let row = 0; row < rows; row++) {
      for (let k = 0; k < n; k++) out.push({ side, row: row as 0 | 1, along: lo + ((k + 0.5) * (hi - lo)) / n, mid });
    }
  }
  return out;
}

/** The pitch (m) at which `rows` rows of boxes fit the triangle budget; grows by 15 % until they do. */
function fitPitch(b: SlabBox, rows: number, budget: number): number {
  let pitch = 12;
  for (let guard = 0; guard < 60; guard++) {
    if (slots(b, rows, pitch).length * BOX_TRIANGLES <= budget) return pitch;
    pitch *= 1.15;
  }
  return pitch;
}

/**
 * The surroundings geometry for a slab box, or `null` at Low. `bid` is the fade-table index of every vertex (the roof
 * material reads it; pass an index the see-through fade never writes). Deterministic in `slabBox`, `seed` and `tier`.
 */
export function buildSurroundings(slabBox: SlabBox, seed: number, tier: QualityTier, bid = 0): BufferGeometry | null {
  if (tier === "low") return null;
  const b = slabBox;
  const a: Acc = { pos: [], nor: [], col: [], uv: [], idx: [] };
  // Ring road (four rectangles; the north and south ones span the corners) and four spurs out to the reach.
  const r0 = ROAD_INNER_M, r1 = ROAD_OUTER_M;
  road(a, b.minX - r1, b.maxX + r1, b.minZ - r1, b.minZ - r0);
  road(a, b.minX - r1, b.maxX + r1, b.maxZ + r0, b.maxZ + r1);
  road(a, b.minX - r1, b.minX - r0, b.minZ - r0, b.maxZ + r0);
  road(a, b.maxX + r0, b.maxX + r1, b.minZ - r0, b.maxZ + r0);
  const midX = (b.minX + b.maxX) / 2, midZ = (b.minZ + b.maxZ) / 2, h = SPUR_WIDTH_M / 2;
  road(a, midX - h, midX + h, b.minZ - SURROUND_REACH_M, b.minZ - r1);
  road(a, midX - h, midX + h, b.maxZ + r1, b.maxZ + SURROUND_REACH_M);
  road(a, b.minX - SURROUND_REACH_M, b.minX - r1, midZ - h, midZ + h);
  road(a, b.maxX + r1, b.maxX + SURROUND_REACH_M, midZ - h, midZ + h);
  const roadTriangles = a.idx.length / 3;
  const rows = tier === "high" ? 2 : 1;
  const pitch = fitPitch(b, rows, SURROUND_BUDGET[tier] - roadTriangles);
  slots(b, rows, pitch).forEach((s, i) => {
    const r = (k: number): number => hash32(seed, i * 8 + k) / 4294967296;
    const width = pitch * (0.55 + 0.3 * r(0));
    const depth = (s.row === 0 ? 10 : 8) + r(1) * 6;
    const height = (s.row === 0 ? 5 : 8) + r(2) * (SURROUND_MAX_HEIGHT_M - (s.row === 0 ? 5 : 8));
    if (Math.abs(s.along - s.mid) < SPUR_WIDTH_M / 2 + width / 2 + 2) return; // keep the spur road clear
    const near = s.row === 0 ? ROW0_OFFSET_M : ROW1_OFFSET_M;
    const colour = BUILDING_COLOURS[hash32(seed, i * 8 + 3) % BUILDING_COLOURS.length]!;
    const a0 = s.along - width / 2, a1 = s.along + width / 2;
    if (s.side === "north") box(a, a0, a1, b.minZ - near - depth, b.minZ - near, height, colour);
    else if (s.side === "south") box(a, a0, a1, b.maxZ + near, b.maxZ + near + depth, height, colour);
    else if (s.side === "west") box(a, b.minX - near - depth, b.minX - near, a0, a1, height, colour);
    else box(a, b.maxX + near, b.maxX + near + depth, a0, a1, height, colour);
  });
  const n = a.pos.length / 3;
  const buffers: RoofBuffers = {
    positions: new Float32Array(a.pos), normals: new Float32Array(a.nor), colors: new Float32Array(a.col),
    indices: new Uint32Array(a.idx), uv: new Float32Array(a.uv), bid: new Float32Array(n).fill(bid), edge: new Float32Array(n),
  };
  return roofGeometry(buffers);
}
