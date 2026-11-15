// Ray and box helpers for the building-occlusion property (render-3d-readability Property 7, now on the
// visual-city-shape pipeline). Footprints come from clipAll and heights from scaledHeights, so the test
// checks production output with an independent exact segment-versus-prism test.
import type { Maze } from "../../maze/types";
import { mazeExtent } from "../../game/render/extent";
import type { CanvasSize } from "../../game/render/layout";
import { driftVariants, fitCameraToPoints, slabFitMargins, TILT_DEG, type CameraPose } from "../../game/render3d/camera";
import { buildCity } from "../../game/render3d/city/scene-city";
import { DETAIL } from "../../game/render3d/city/detail-config";
import type { CityInput } from "../../game/render3d/city/loader";
import { streetTargets } from "../../game/render3d/city/heights";
import { buildOccluderIndex, findOccluders } from "../../game/render3d/city/occlusion";
import { MAX_HEIGHT } from "../../game/render3d/city/max-height";
import { pointInRing, segmentsIntersect } from "../../game/render3d/city/ring";
import type { Ring } from "../../game/render3d/city/ring";
import { syntheticCity } from "./synthetic-city";

export const VIEWPORTS: readonly CanvasSize[] = [
  { width: 1280, height: 720 },
  { width: 1920, height: 1080 },
  { width: 1080, height: 1729 },
  { width: 1080, height: 1920 }, // 9:16
  { width: 2520, height: 1080 }, // 21:9
];
export const SAMPLE_SPACING = 5;
export const BUCKET = 32;
export const SHRINK = 1e-6; // a segment that only grazes a box face does not count as hidden
export const TILT = (TILT_DEG * Math.PI) / 180;

export type Box = { x0: number; x1: number; z0: number; z1: number; h: number };
export type Pt = readonly [number, number];
export type BoxIndex = Map<number, Box[]>;

/** Numeric bucket key (no string allocation in the hot loop). */
export function bucketKey(bx: number, bz: number): number {
  return (bx + 8192) * 16384 + (bz + 8192);
}

/** Indexes boxes by the bucket that holds each box's low corner. */
export function indexBoxes(boxes: readonly Box[]): BoxIndex {
  const map: BoxIndex = new Map();
  for (const box of boxes) {
    const key = bucketKey(Math.floor(box.x0 / BUCKET), Math.floor(box.z0 / BUCKET));
    const list = map.get(key);
    if (list) list.push(box);
    else map.set(key, [box]);
  }
  return map;
}

/** Slab test of the segment a + t (b - a), t in [0, 1], against one box. */
export function hits(box: Box, a: readonly number[], b: readonly number[]): boolean {
  let t0 = 0;
  let t1 = 1;
  const lo = [box.x0 + SHRINK, SHRINK, box.z0 + SHRINK];
  const hi = [box.x1 - SHRINK, box.h - SHRINK, box.z1 - SHRINK];
  for (let k = 0; k < 3; k++) {
    const d = (b[k] as number) - (a[k] as number);
    if (Math.abs(d) < 1e-12) {
      if ((a[k] as number) < (lo[k] as number) || (a[k] as number) > (hi[k] as number)) return false;
      continue;
    }
    let ta = ((lo[k] as number) - (a[k] as number)) / d;
    let tb = ((hi[k] as number) - (a[k] as number)) / d;
    if (ta > tb) [ta, tb] = [tb, ta];
    t0 = Math.max(t0, ta);
    t1 = Math.min(t1, tb);
    if (t0 > t1) return false;
  }
  return true;
}

/**
 * Boxes whose footprint overlaps the bounding box of the part of the segment below the tallest roof
 * (the only part that can hit), read from the bucket index, then the exact slab test.
 */
export function blocked(index: BoxIndex, sample: readonly number[], from: readonly number[]): boolean {
  const dy = from[1] as number;
  const top = Math.min(1, MAX_HEIGHT / dy);
  const sx = sample[0] as number;
  const sz = sample[2] as number;
  const ex = sx + ((from[0] as number) - sx) * top;
  const ez = sz + ((from[2] as number) - sz) * top;
  const tipped = [ex, Math.min(MAX_HEIGHT, dy), ez];
  const minX = Math.min(sx, ex);
  const maxX = Math.max(sx, ex);
  const minZ = Math.min(sz, ez);
  const maxZ = Math.max(sz, ez);
  // A box has its low corner in a bucket; it overlaps the segment box only if x0 in (minX - 64, maxX).
  const reach = 64;
  const bx0 = Math.floor((minX - reach) / BUCKET);
  const bx1 = Math.floor(maxX / BUCKET);
  const bz0 = Math.floor((minZ - reach) / BUCKET);
  const bz1 = Math.floor(maxZ / BUCKET);
  for (let ix = bx0; ix <= bx1; ix++) {
    for (let iz = bz0; iz <= bz1; iz++) {
      const list = index.get(bucketKey(ix, iz));
      if (!list) continue;
      for (const box of list) {
        if (box.x0 >= maxX || box.x1 <= minX || box.z0 >= maxZ || box.z1 <= minZ) continue;
        if (hits(box, sample, tipped)) return true;
      }
    }
  }
  return false;
}

/** A building as a prism: scene [x, z] ring and height. */
export type Prism = { ring: Ring; h: number; x0: number; x1: number; z0: number; z1: number };

function prismOf(ring: Ring, h: number): Prism {
  const xs = ring.map((p) => p[0]);
  const zs = ring.map((p) => p[1]);
  return { ring, h, x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) };
}

/** True when the segment a to b passes through the prism (a grazing contact does not count). */
export function hitsPrism(p: Prism, a: readonly number[], b: readonly number[]): boolean {
  const dy = (b[1] as number) - (a[1] as number);
  // Part of the segment below the roof: y(t) <= h - SHRINK.
  const tMax = dy > 1e-12 ? Math.min(1, (p.h - SHRINK - (a[1] as number)) / dy) : 1;
  if (tMax <= 0) return false;
  const q0: Pt = [a[0] as number, a[2] as number];
  const q1: Pt = [q0[0] + ((b[0] as number) - q0[0]) * tMax, q0[1] + ((b[2] as number) - q0[1]) * tMax];
  const n = p.ring.length;
  // The shrink keeps a segment that only touches the boundary from counting: test the midpoint of each crossing.
  if (pointInRing(q0, p.ring) && !onBoundary(p.ring, q0)) return true;
  if (pointInRing(q1, p.ring) && !onBoundary(p.ring, q1)) return true;
  let crossings = 0;
  for (let i = 0; i < n; i++) {
    if (segmentsIntersect(q0, q1, p.ring[i] as Pt, p.ring[(i + 1) % n] as Pt)) crossings++;
  }
  if (crossings < 2) return false;
  // Two or more crossings: sample the middle of the segment to reject a pure graze.
  for (const t of [0.25, 0.5, 0.75]) {
    const m: Pt = [q0[0] + (q1[0] - q0[0]) * t, q0[1] + (q1[1] - q0[1]) * t];
    if (pointInRing(m, p.ring) && !onBoundary(p.ring, m)) return true;
  }
  return false;
}

function onBoundary(ring: Ring, q: Pt): boolean {
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i] as Pt;
    const b = ring[(i + 1) % ring.length] as Pt;
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const len2 = dx * dx + dz * dz;
    const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((q[0] - a[0]) * dx + (q[1] - a[1]) * dz) / len2));
    if (Math.hypot(a[0] + t * dx - q[0], a[1] + t * dz - q[1]) < 1e-4) return true;
  }
  return false;
}

export type PrismIndex = Map<number, Prism[]>;

export function indexPrisms(prisms: readonly Prism[]): PrismIndex {
  const map: PrismIndex = new Map();
  for (const p of prisms) {
    for (let ix = Math.floor(p.x0 / BUCKET); ix <= Math.floor(p.x1 / BUCKET); ix++) {
      for (let iz = Math.floor(p.z0 / BUCKET); iz <= Math.floor(p.z1 / BUCKET); iz++) {
        const key = bucketKey(ix, iz);
        const list = map.get(key);
        if (list) list.push(p);
        else map.set(key, [p]);
      }
    }
  }
  return map;
}

/** True when a prism hides `sample` from `from`: only the part of the line below MAX_HEIGHT can hit. */
export function prismBlocked(index: PrismIndex, sample: readonly number[], from: readonly number[]): boolean {
  return prismsBlocking(index, sample, from).length > 0;
}

/** Every prism that hides `sample` from `from` (only the part of the line below MAX_HEIGHT can hit). */
export function prismsBlocking(index: PrismIndex, sample: readonly number[], from: readonly number[]): Prism[] {
  const dy = from[1] as number;
  const top = Math.min(1, MAX_HEIGHT / dy);
  const sx = sample[0] as number;
  const sz = sample[2] as number;
  const ex = sx + ((from[0] as number) - sx) * top;
  const ez = sz + ((from[2] as number) - sz) * top;
  const tipped = [ex, Math.min(MAX_HEIGHT, dy), ez];
  const seen = new Set<Prism>();
  const steps = Math.max(1, Math.ceil(Math.hypot(ex - sx, ez - sz) / (BUCKET / 2)));
  for (let s = 0; s <= steps; s++) {
    const px = sx + ((ex - sx) * s) / steps;
    const pz = sz + ((ez - sz) * s) / steps;
    for (let i = -1; i <= 1; i++) {
      for (let j = -1; j <= 1; j++) {
        for (const p of index.get(bucketKey(Math.floor(px / BUCKET) + i, Math.floor(pz / BUCKET) + j)) ?? []) seen.add(p);
      }
    }
  }
  return [...seen].filter((p) => hitsPrism(p, sample, tipped));
}

/**
 * The street points the caps protect (Property 9): junctions plus centreline points every 3 m, at y = 0
 * (scene space). `streetTargets` is the production definition; the prism test below is independent of it.
 */
export function samples(maze: Maze): [number, number, number][] {
  return streetTargets(maze).map(([x, z]): [number, number, number] => [x, 0, z]);
}

export type BuiltCity = { prisms: Prism[]; poses: { v: CanvasSize; from: number[] }[] };

/** Builds the synthetic city through the production pipeline and fits the camera at every viewport (with drift). */
export function prepareCity(maze: Maze, input: CityInput | null = syntheticCity(maze)): BuiltCity {
  const built = buildCity(maze, input, DETAIL);
  const city = built.city;
  const prisms = city ? city.footprints.map((f, i) => prismOf(city.footprintRings[i] as Ring, f.height)) : [];
  const poses: BuiltCity["poses"] = [];
  for (const v of VIEWPORTS) {
    const fit: CameraPose = fitCameraToPoints(built.framePoints, v, slabFitMargins(v), TILT_DEG);
    for (const d of driftVariants(fit)) poses.push({ v, from: [d.position.x, d.position.y, d.position.z] });
  }
  return { prisms, poses };
}

/**
 * Indices (into `prep.prisms`) of every building that hides some sample from some fitted camera.
 * Heights are no longer limited to keep streets visible (visual-gothic-tracking Requirement 3.5), so
 * hiding buildings are expected; they must be in the occluder set that drives See_Through_Fade.
 */
export function hidingBuildings(maze: Maze, prep: BuiltCity = prepareCity(maze)): Set<number> {
  const index = indexPrisms(prep.prisms);
  const at = new Map<Prism, number>(prep.prisms.map((p, i) => [p, i]));
  const out = new Set<number>();
  for (const s of samples(maze)) {
    for (const { from } of prep.poses) for (const p of prismsBlocking(index, s, from)) out.add(at.get(p) as number);
  }
  return out;
}

/** Buildings the production `findOccluders` marks for any street sample from any fitted camera. */
export function occluderSet(maze: Maze, prep: BuiltCity = prepareCity(maze)): Set<number> {
  const index = buildOccluderIndex(
    prep.prisms.map((p) => p.ring),
    prep.prisms.map((p) => p.h),
  );
  const targets = samples(maze);
  const out = new Set<number>();
  for (const { from } of prep.poses) {
    const bytes = findOccluders(index, { pose: { position: { x: from[0] as number, y: from[1] as number, z: from[2] as number } }, targets });
    for (let i = 0; i < bytes.length; i++) if (bytes[i] === 1) out.add(i);
  }
  return out;
}

/** Returns a description of a hiding building that is not in the occluder set, or null. */
export function firstHidden(maze: Maze, prep: BuiltCity = prepareCity(maze)): string | null {
  const hiding = hidingBuildings(maze, prep);
  const occluders = occluderSet(maze, prep);
  for (const i of hiding) {
    if (!occluders.has(i)) return `building ${i} hides a street sample but is not an occluder`;
  }
  return null;
}

/** Fit of the extent only (used by tests that need a pose without a city). */
export function extentOf(maze: Maze): ReturnType<typeof mazeExtent> {
  return mazeExtent(maze);
}
