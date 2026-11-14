// Ray and box helpers for the building-occlusion property (render-3d-readability, Property 7).
import type { Maze } from "../../maze/types";
import { buildBuildings, buildingGrid } from "../../game/render3d/buildings";
import { fitCamera, MAX_BUILDING_HEIGHT, RENDER3D_MARGIN, TILT_DEG, type CameraPose } from "../../game/render3d/camera";
import { CELL } from "../../game/render3d/footprints";
import { SIDEWALK_WIDTH, STREET_WIDTH } from "../../game/render3d/streets";
import { mazeExtent } from "../../game/render/extent";
import type { CanvasSize } from "../../game/render/layout";

export const VIEWPORTS: readonly CanvasSize[] = [
  { width: 1280, height: 720 },
  { width: 1920, height: 1080 },
  { width: 1080, height: 1729 },
  { width: 1080, height: 1920 }, // 9:16
  { width: 2520, height: 1080 }, // 21:9
];
export const SAMPLE_SPACING = 5;
export const LATERAL = [-11, 0, 11] as const;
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

/** Building boxes in Scene_Space (x east, z = -y), indexed by bucket. */
export function boxIndex(maze: Maze): BoxIndex {
  const grid = buildingGrid(maze);
  const boxes: Box[] = [];
  for (const spec of buildBuildings(maze)) {
    for (const cell of spec.cells) {
      const c = cell % grid.cols;
      const r = (cell - c) / grid.cols;
      const x0 = grid.minX + c * CELL;
      const y0 = grid.minY + r * CELL;
      boxes.push({ x0, x1: x0 + CELL, z0: -(y0 + CELL), z1: -y0, h: spec.height });
    }
  }
  return indexBoxes(boxes);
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
  const top = Math.min(1, MAX_BUILDING_HEIGHT / dy);
  const sx = sample[0] as number;
  const sz = sample[2] as number;
  const ex = sx + ((from[0] as number) - sx) * top;
  const ez = sz + ((from[2] as number) - sz) * top;
  const tipped = [ex, MAX_BUILDING_HEIGHT, ez];
  const minX = Math.min(sx, ex);
  const maxX = Math.max(sx, ex);
  const minZ = Math.min(sz, ez);
  const maxZ = Math.max(sz, ez);
  // A box has its low corner in a bucket; it overlaps the segment box only if x0 in (minX - CELL, maxX).
  const bx0 = Math.floor((minX - CELL) / BUCKET);
  const bx1 = Math.floor(maxX / BUCKET);
  const bz0 = Math.floor((minZ - CELL) / BUCKET);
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

/** Corridor points every 5 m, plus points 11 m either side (perpendicular to the segment). */
export function* samples(maze: Maze): Generator<[number, number, number]> {
  for (const k of maze.corridors) {
    const pl = k.polyline as readonly Pt[];
    for (let i = 0; i + 1 < pl.length; i++) {
      const [ax, ay] = pl[i] as Pt;
      const [bx, by] = pl[i + 1] as Pt;
      const len = Math.hypot(bx - ax, by - ay);
      if (len === 0) continue;
      const nx = -(by - ay) / len;
      const ny = (bx - ax) / len;
      const n = Math.max(1, Math.ceil(len / SAMPLE_SPACING));
      for (let s = 0; s <= n; s++) {
        const px = ax + ((bx - ax) * s) / n;
        const py = ay + ((by - ay) * s) / n;
        for (const off of LATERAL) yield [px + nx * off, 0, -(py + ny * off)];
      }
    }
  }
}

export function fitPose(maze: Maze, canvas: CanvasSize): CameraPose {
  const e = mazeExtent(maze);
  const reach = STREET_WIDTH / 2 + SIDEWALK_WIDTH;
  const ext = { minX: e.minX - reach, minY: e.minY - reach, maxX: e.maxX + reach, maxY: e.maxY + reach };
  return fitCamera(ext, canvas, RENDER3D_MARGIN, TILT_DEG);
}

/** Everything that does not depend on the building seed: corridor samples and the five fitted cameras. */
export type Prepared = {
  samples: [number, number, number][];
  poses: { v: CanvasSize; from: number[] }[];
};

export function prepare(maze: Maze): Prepared {
  return {
    samples: [...samples(maze)],
    poses: VIEWPORTS.map((v) => {
      const p = fitPose(maze, v).position;
      return { v, from: [p.x, p.y, p.z] };
    }),
  };
}

/** Returns a description of the first hidden sample, or null. `prep` may be shared across building seeds. */
export function firstHidden(maze: Maze, prep: Prepared = prepare(maze)): string | null {
  const index = boxIndex(maze);
  // Parallel ray at exactly the play tilt (toward the camera: up and south).
  const parallel = [0, Math.cos(TILT), Math.sin(TILT)] as const;
  for (const s of prep.samples) {
    for (const { v, from } of prep.poses) {
      if (blocked(index, s, from)) return `camera ray hidden at ${JSON.stringify(s)} in ${v.width}x${v.height}`;
    }
    const far = [s[0] + parallel[0] * 1000, parallel[1] * 1000, s[2] + parallel[2] * 1000];
    if (blocked(index, s, far)) return `parallel ray at tilt ${TILT_DEG} hidden at ${JSON.stringify(s)}`;
  }
  return null;
}
