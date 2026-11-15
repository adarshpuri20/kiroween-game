/**
 * Roof plan (visual-gothic-tracking task 5.1, Requirements 4.1 to 4.5, 4.13).
 * Pure and deterministic: the plan depends only on the seed, the footprint rings and the heights.
 * Every building gets a base style, so no roof is flat. No Math.random; choices come from `hash32`.
 */
import { hash32 } from "../prng";
import { ringArea } from "./ring";
import type { Point, Ring } from "./ring";

export type RoofBase = "parapet" | "gable" | "hip";
export type RoofTower = null | "spire" | "bell";
export type RoofPlan = {
  base: RoofBase;
  /** Corner turrets with conical caps. */
  turrets: 0 | 1 | 2;
  tower: RoofTower;
};
export type RoofBuildingInput = { id: number; ring: Ring; height: number };

export const ROOF_SALT = 0x726f6f66; // "roof"
export const TOWER_SALT = 0x746f7772; // "towr"
export const SPIRE_SALT = 0x73706972; // "spir"

/** Base style shares in percent: parapet 35, gable 30, hip 35. */
export const PARAPET_SHARE = 5; // roof-read fix [was 15, task 8.2: 35]: a parapet reads as a flat slab from the play camera
export const GABLE_SHARE = 35; // [was 40]; hip is the rest, 60 (a gable too wide for its rise becomes a hip)
/** A ring whose area over convex-hull area is below this falls back to a parapet. */
export const MIN_CONVEXITY = 0.5; // roof-read fix [was 0.85]: the hip retries shorter runs, so notched rings can pitch
export const MIN_PITCHED_AREA_M2 = 40;
export const TURRET_MIN_AREA_M2 = 150; // task 8.2 fold-in [task 5.5 C1: 300, before that 400]
export const TURRET_TWO_AREA_M2 = 800; // [was 1200]
/** Share of buildings (the tallest) that forms the tower pool. */
export const TOWER_POOL = 0.3; // [was 0.2]
/** Share of the pool that gets a tower. */
export const TOWER_SHARE = 0.6; // [was 0.5]
/** Share of the towers that are spires; the rest are bell towers. */
export const SPIRE_SHARE = 0.75; // [was 0.6]

function cross(o: Point, a: Point, b: Point): number {
  return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
}

/** Convex hull area by Andrew's monotone chain. */
function hullArea(ring: Ring): number {
  const pts = [...ring].sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  if (pts.length < 3) return 0;
  const build = (list: readonly Point[]): Point[] => {
    const out: Point[] = [];
    for (const p of list) {
      while (out.length >= 2 && cross(out[out.length - 2] as Point, out[out.length - 1] as Point, p) <= 0) out.pop();
      out.push(p);
    }
    out.pop();
    return out;
  };
  const hull = [...build(pts), ...build([...pts].reverse())];
  return ringArea(hull);
}

/** Footprint area divided by its convex hull area, in [0, 1]. 1 for a convex ring, 0 for a degenerate one. */
export function convexity(ring: Ring): number {
  const hull = hullArea(ring);
  return hull > 1e-9 ? Math.min(1, ringArea(ring) / hull) : 0;
}

function baseStyle(seed: number, id: number, ring: Ring, area: number): RoofBase {
  if (area < MIN_PITCHED_AREA_M2 || convexity(ring) < MIN_CONVEXITY) return "parapet";
  const r = hash32((seed ^ ROOF_SALT) | 0, id) % 100;
  if (r < PARAPET_SHARE) return "parapet";
  if (r < PARAPET_SHARE + GABLE_SHARE) return "gable";
  return "hip";
}

/** Indices of the buildings that get a tower, in hash-rank order (first gets the first style slot). */
function towerRanks(buildings: readonly RoofBuildingInput[], seed: number): number[] {
  const n = buildings.length;
  const byHeight = buildings
    .map((b, i) => i)
    .sort((a, b) => {
      const A = buildings[a] as RoofBuildingInput;
      const B = buildings[b] as RoofBuildingInput;
      return B.height - A.height || A.id - B.id;
    });
  const pool = byHeight.slice(0, Math.ceil(TOWER_POOL * n));
  const ranked = pool.sort((a, b) => {
    const A = buildings[a] as RoofBuildingInput;
    const B = buildings[b] as RoofBuildingInput;
    const ha = hash32((seed ^ TOWER_SALT) | 0, A.id);
    const hb = hash32((seed ^ TOWER_SALT) | 0, B.id);
    return ha - hb || A.id - B.id;
  });
  return ranked.slice(0, Math.ceil(TOWER_SHARE * pool.length));
}

/**
 * One plan per input building, in input order. Turrets: one at area >= TURRET_MIN_AREA_M2, two at
 * area >= TURRET_TWO_AREA_M2. Towers: ceil(0.5 x pool) of the tallest 20% (ties by id), 60% spires.
 */
export function planRoofs(buildings: readonly RoofBuildingInput[], seed: number): RoofPlan[] {
  const plans: RoofPlan[] = buildings.map((b) => {
    const area = ringArea(b.ring);
    const turrets = area >= TURRET_TWO_AREA_M2 ? 2 : area >= TURRET_MIN_AREA_M2 ? 1 : 0;
    return { base: baseStyle(seed, b.id, b.ring, area), turrets, tower: null };
  });
  const towers = towerRanks(buildings, seed);
  const bySpireRank = [...towers].sort((a, b) => {
    const A = buildings[a] as RoofBuildingInput;
    const B = buildings[b] as RoofBuildingInput;
    return hash32((seed ^ SPIRE_SALT) | 0, A.id) - hash32((seed ^ SPIRE_SALT) | 0, B.id) || A.id - B.id;
  });
  const spires = Math.round(SPIRE_SHARE * bySpireRank.length);
  bySpireRank.forEach((index, rank) => {
    (plans[index] as RoofPlan).tower = rank < spires ? "spire" : "bell";
  });
  return plans;
}
