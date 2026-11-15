// CPU estimate of the F4 counts (design.md, "F4 investigation approach"). Pure: no Three.js, no GL.
// `projectedDetail` projects every lane-marking and crosswalk quad of the street detail geometry with the real
// camera maths and estimates how many clean pixels (3x3 purity rule) each class can have. It is an estimate, so
// a pass here is necessary and the browser run stays the gate. Development-only: tests and the hook import it.

import type { CanvasSize } from "../../render/layout";
import { projectToCanvas, type CameraPose } from "../camera";
import { DetailClass } from "../city/strip";
import type { Vec3 } from "../world";

export type DetailQuads = { positions: ArrayLike<number>; classes: ArrayLike<number> };

export type DetailEstimate = {
  /** Quads of each class that project in front of the camera. */
  laneQuads: number;
  crosswalkQuads: number;
  /** Design estimate: `max(0, w - 2) * max(0, h - 2)` of each quad's axis-aligned screen bound, summed. */
  laneBoundPixels: number;
  crosswalkBoundPixels: number;
  /** Tighter estimate: the same rule on the quad's own projected side lengths (no growth from a diagonal). */
  laneCleanPixels: number;
  crosswalkCleanPixels: number;
  /** Screen width of the narrowest lane marking, pixels (a dash this thin has no clean pixel under 3). */
  laneMinWidthPx: number;
  laneMeanWidthPx: number;
  crosswalkMeanWidthPx: number;
};

/** The quads of one detail class: four consecutive vertices each, as the street builder writes them. */
export function quadsOfClass(d: DetailQuads, cls: number): Vec3[][] {
  const out: Vec3[][] = [];
  const n = d.classes.length;
  for (let i = 0; i < n; ) {
    if (d.classes[i] !== cls || i + 3 >= n) { i++; continue; }
    const q: Vec3[] = [];
    for (let k = 0; k < 4; k++) {
      const v = i + k;
      q.push({ x: d.positions[v * 3]!, y: d.positions[v * 3 + 1]!, z: d.positions[v * 3 + 2]! });
    }
    out.push(q);
    i += 4;
  }
  return out;
}

const clean = (w: number, h: number): number => Math.max(0, w - 2) * Math.max(0, h - 2);

type Sized = { bound: number; tight: number; width: number };

function sizeOf(pose: CameraPose, canvas: CanvasSize, q: readonly Vec3[]): Sized | null {
  const p = q.map((v) => projectToCanvas(pose, canvas, v));
  if (p.some((v) => v === null)) return null;
  const pts = p as { x: number; y: number }[];
  const xs = pts.map((v) => v.x);
  const ys = pts.map((v) => v.y);
  const bw = Math.max(...xs) - Math.min(...xs);
  const bh = Math.max(...ys) - Math.min(...ys);
  // Quad order is a, b, c, d: a-b is the lateral side, b-c the arc-length side.
  const side = (a: number, b: number): number => Math.hypot(pts[a]!.x - pts[b]!.x, pts[a]!.y - pts[b]!.y);
  const lateral = side(0, 1);
  const along = side(1, 2);
  return { bound: clean(bw, bh), tight: clean(lateral, along), width: Math.min(lateral, along) };
}

/** Estimated clean pixels of the lane markings and crosswalks at `viewport` seen from `pose`. */
export function projectedDetail(viewport: CanvasSize, pose: CameraPose, detail: DetailQuads): DetailEstimate {
  const sum = (cls: number): { n: number; bound: number; tight: number; minW: number; meanW: number } => {
    let n = 0;
    let bound = 0;
    let tight = 0;
    let minW = Infinity;
    let totalW = 0;
    for (const q of quadsOfClass(detail, cls)) {
      const s = sizeOf(pose, viewport, q);
      if (!s) continue;
      n++;
      bound += s.bound;
      tight += s.tight;
      minW = Math.min(minW, s.width);
      totalW += s.width;
    }
    return { n, bound, tight, minW: n > 0 ? minW : 0, meanW: n > 0 ? totalW / n : 0 };
  };
  const lane = sum(DetailClass.MARKING);
  const cross = sum(DetailClass.CROSSWALK);
  return {
    laneQuads: lane.n,
    crosswalkQuads: cross.n,
    laneBoundPixels: lane.bound,
    crosswalkBoundPixels: cross.bound,
    laneCleanPixels: lane.tight,
    crosswalkCleanPixels: cross.tight,
    laneMinWidthPx: lane.minW,
    laneMeanWidthPx: lane.meanW,
    crosswalkMeanWidthPx: cross.meanW,
  };
}

export type Disc = { x: number; z: number };

/**
 * Share of the sampled points of the quads of `cls` that lie inside a disc of `radius` around any centre.
 * Each quad is sampled on a regular grid of `grid` x `grid` points. 0 with no quads.
 */
export function discCoverage(d: DetailQuads, cls: number, centres: readonly Disc[], radius: number, grid = 4): number {
  let inside = 0;
  let total = 0;
  const r2 = radius * radius;
  for (const q of quadsOfClass(d, cls)) {
    const [a, b, c, e] = q as [Vec3, Vec3, Vec3, Vec3];
    for (let i = 0; i < grid; i++) {
      for (let j = 0; j < grid; j++) {
        const u = (i + 0.5) / grid;
        const v = (j + 0.5) / grid;
        // Bilinear point of the quad (a, b along the lateral side; a to e along the arc).
        const x = (a.x * (1 - u) + b.x * u) * (1 - v) + (e.x * (1 - u) + c.x * u) * v;
        const z = (a.z * (1 - u) + b.z * u) * (1 - v) + (e.z * (1 - u) + c.z * u) * v;
        total++;
        if (centres.some((p) => (p.x - x) ** 2 + (p.z - z) ** 2 < r2)) inside++;
      }
    }
  }
  return total > 0 ? inside / total : 0;
}

/**
 * Share of the lane-marking arc length that no pickup covers. A pickup covers `footprintM` along the
 * centreline around its position. Samples the midline of every dash every 0.5 m. 0 with no dashes.
 */
export function dashShareUncovered(d: DetailQuads, pickups: readonly Disc[], footprintM: number): number {
  let free = 0;
  let total = 0;
  const half2 = (footprintM / 2) ** 2;
  for (const q of quadsOfClass(d, DetailClass.MARKING)) {
    const [a, b, c, e] = q as [Vec3, Vec3, Vec3, Vec3];
    const sx = (a.x + b.x) / 2;
    const sz = (a.z + b.z) / 2;
    const ex = (e.x + c.x) / 2;
    const ez = (e.z + c.z) / 2;
    const len = Math.hypot(ex - sx, ez - sz);
    const steps = Math.max(1, Math.ceil(len / 0.5));
    for (let k = 0; k < steps; k++) {
      const t = (k + 0.5) / steps;
      const x = sx + (ex - sx) * t;
      const z = sz + (ez - sz) * t;
      total += len / steps;
      if (!pickups.some((p) => (p.x - x) ** 2 + (p.z - z) ** 2 < half2)) free += len / steps;
    }
  }
  return total > 0 ? free / total : 0;
}
