/**
 * Ring geometry helpers for roofs (visual-gothic-tracking task 5.2). Pure and deterministic.
 * Rings are clean counter-clockwise lists of Local_Plane [x, y] points in metres.
 */
import { distanceToSegment, pointInRing } from "./ring";
import type { Point, Ring } from "./ring";

export type Rect = {
  cx: number;
  cy: number;
  /** Unit long axis. */
  ux: number;
  uy: number;
  halfLong: number;
  halfShort: number;
};

// Memos keyed by ring identity: the trim search draws one building up to seven times with the same ring.
// Rings are never mutated after they are built, and the cached results are only read.
const rectMemo = new WeakMap<Ring, Rect>();
const interiorMemo = new WeakMap<Ring, Interior | null>();

/** Minimum-area bounding rectangle over the ring's edge directions. The long axis is `(ux, uy)`. */
export function minAreaRect(ring: Ring): Rect {
  const hit = rectMemo.get(ring);
  if (hit) return hit;
  const r = computeMinAreaRect(ring);
  rectMemo.set(ring, r);
  return r;
}

function computeMinAreaRect(ring: Ring): Rect {
  let best: Rect | null = null;
  let bestArea = Infinity;
  const n = ring.length;
  for (let i = 0; i < n; i++) {
    const a = ring[i] as Point;
    const b = ring[(i + 1) % n] as Point;
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len < 1e-9) continue;
    const ux = (b[0] - a[0]) / len;
    const uy = (b[1] - a[1]) / len;
    let u0 = Infinity;
    let u1 = -Infinity;
    let w0 = Infinity;
    let w1 = -Infinity;
    for (const p of ring) {
      const u = p[0] * ux + p[1] * uy;
      const w = -p[0] * uy + p[1] * ux;
      u0 = Math.min(u0, u);
      u1 = Math.max(u1, u);
      w0 = Math.min(w0, w);
      w1 = Math.max(w1, w);
    }
    const area = (u1 - u0) * (w1 - w0);
    if (area >= bestArea - 1e-9) continue;
    bestArea = area;
    const mu = (u0 + u1) / 2;
    const mw = (w0 + w1) / 2;
    const cx = mu * ux - mw * uy;
    const cy = mu * uy + mw * ux;
    best =
      u1 - u0 >= w1 - w0
        ? { cx, cy, ux, uy, halfLong: (u1 - u0) / 2, halfShort: (w1 - w0) / 2 }
        : { cx, cy, ux: -uy, uy: ux, halfLong: (w1 - w0) / 2, halfShort: (u1 - u0) / 2 };
  }
  const p = ring[0] ?? [0, 0];
  return best ?? { cx: p[0], cy: p[1], ux: 1, uy: 0, halfLong: 0, halfShort: 0 };
}

/** Distance from `p` to the nearest ring edge. */
export function clearance(p: Point, ring: Ring): number {
  let m = Infinity;
  for (let i = 0; i < ring.length; i++) m = Math.min(m, distanceToSegment(p, ring[i] as Point, ring[(i + 1) % ring.length] as Point));
  return m;
}

/** Distance from `p` to the ring when outside it, 0 when inside or on it. */
export function outsideDistance(p: Point, ring: Ring): number {
  return pointInRing(p, ring) ? 0 : clearance(p, ring);
}

export type Avoid = { c: Point; r: number };
export type Interior = { point: Point; clearance: number };

/** The interior point farthest from every edge (coarse grid, refined twice), keeping `avoid` discs free. Null if none. */
export function bestInterior(ring: Ring, avoid: readonly Avoid[] = []): Interior | null {
  if (avoid.length > 0) return computeBestInterior(ring, avoid);
  if (interiorMemo.has(ring)) return interiorMemo.get(ring) as Interior | null;
  const r = computeBestInterior(ring, avoid);
  interiorMemo.set(ring, r);
  return r;
}

function computeBestInterior(ring: Ring, avoid: readonly Avoid[]): Interior | null {
  const GRID = 10;
  let x0 = Infinity;
  let x1 = -Infinity;
  let y0 = Infinity;
  let y1 = -Infinity;
  for (const p of ring) {
    x0 = Math.min(x0, p[0]);
    x1 = Math.max(x1, p[0]);
    y0 = Math.min(y0, p[1]);
    y1 = Math.max(y1, p[1]);
  }
  let best: Interior | null = null;
  for (let pass = 0; pass < 3; pass++) {
    const sx = (x1 - x0) / GRID;
    const sy = (y1 - y0) / GRID;
    for (let i = 0; i < GRID; i++) {
      for (let j = 0; j < GRID; j++) {
        const p: Point = [x0 + (i + 0.5) * sx, y0 + (j + 0.5) * sy];
        if (!pointInRing(p, ring)) continue;
        if (avoid.some((a) => Math.hypot(p[0] - a.c[0], p[1] - a.c[1]) < a.r)) continue;
        const cl = clearance(p, ring);
        if (best === null || cl > best.clearance) best = { point: p, clearance: cl };
      }
    }
    if (best === null) return null;
    x0 = best.point[0] - sx;
    x1 = best.point[0] + sx;
    y0 = best.point[1] - sy;
    y1 = best.point[1] + sy;
  }
  return best;
}

const ON_LINE = 1e-9;

/** Inserts the point where each edge crosses the line `f = 0`. */
export function insertCrossings(ring: Ring, f: (p: Point) => number): Point[] {
  const out: Point[] = [];
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i] as Point;
    const b = ring[(i + 1) % ring.length] as Point;
    out.push(a);
    const fa = f(a);
    const fb = f(b);
    if (fa * fb < 0 && Math.abs(fa) > ON_LINE && Math.abs(fb) > ON_LINE) {
      const t = fa / (fa - fb);
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
  }
  return out;
}

/** Sutherland-Hodgman: the part of `ring` where `sign * f >= 0`. Near-duplicate points are removed. */
export function clipHalf(ring: Ring, f: (p: Point) => number, sign: 1 | -1): Point[] {
  const g = (p: Point): number => {
    const v = sign * f(p);
    return Math.abs(v) < ON_LINE ? 0 : v;
  };
  const raw: Point[] = [];
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i] as Point;
    const b = ring[(i + 1) % ring.length] as Point;
    const ga = g(a);
    const gb = g(b);
    if (ga >= 0) raw.push(a);
    if (ga >= 0 !== gb >= 0) {
      const t = ga / (ga - gb);
      raw.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
  }
  const out: Point[] = [];
  for (const p of raw) {
    const last = out[out.length - 1];
    if (!last || Math.hypot(p[0] - last[0], p[1] - last[1]) > 1e-7) out.push(p);
  }
  while (out.length > 1) {
    const a = out[0] as Point;
    const b = out[out.length - 1] as Point;
    if (Math.hypot(a[0] - b[0], a[1] - b[1]) > 1e-7) break;
    out.pop();
  }
  return out;
}
