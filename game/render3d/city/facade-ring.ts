/**
 * Ring preparation for facades and roofs (visual-city-shape task 8.2, Requirements 4.4, 4.7).
 * Pure and deterministic: no Three.js, no randomness. Rings are open [x, y] lists in Local_Plane
 * metres. `chamferRing` cuts convex corners sharper than 30 degrees, `planTop` decides the wall-top
 * and roof rings. Walls (facade.ts) and roofs (roof.ts) both read the same plan, so they always agree.
 */
import { isSelfIntersecting, orientCounterClockwise, signedArea } from "./ring";
import type { Point, Ring } from "./ring";

/** A convex corner turning more than this many degrees gets a chamfer quad. */
export const CHAMFER_ANGLE_DEG = 30;
/** Largest set-back (m) of a chamfered corner along each wall. */
export const CHAMFER_SETBACK_M = 0.3;
/** Inset (m) of the slanted roof-edge band at the wall top (F0). */
export const BAND_INSET_M = 0.15;
/** Width (m) of the lighter roof edge ring (F0). */
export const ROOF_EDGE_M = 0.4;
/** Vertices closer than this (m) are merged before a building is built. */
export const MERGE_EPS_M = 1e-4;

export type RingEdge = {
  kind: "wall" | "chamfer";
  /** Index of the original (deduplicated) ring edge this edge belongs to. */
  seg: number;
  /** Unit outward normal at the edge's start and end (Local_Plane x, y), smoothed where the corner is soft. */
  nStart: Point;
  nEnd: Point;
  /** Unit outward flat normal of the edge. */
  flat: Point;
  length: number;
};

/** `points` in traversal order; `edges[k]` runs from `points[k]` to `points[(k + 1) % points.length]`. */
export type PreparedRing = { points: Point[]; edges: RingEdge[]; segments: number };

/** Counter-clockwise ring with consecutive (and closing) near-duplicate vertices removed. */
export function cleanRing(ring: Ring): Point[] {
  const out: Point[] = [];
  for (const p of orientCounterClockwise(ring)) {
    const last = out[out.length - 1];
    if (!last || Math.hypot(p[0] - last[0], p[1] - last[1]) > MERGE_EPS_M) out.push(p);
  }
  while (out.length > 1) {
    const a = out[0] as Point;
    const b = out[out.length - 1] as Point;
    if (Math.hypot(a[0] - b[0], a[1] - b[1]) > MERGE_EPS_M) break;
    out.pop();
  }
  return out;
}

function at(points: readonly Point[], i: number): Point {
  return points[((i % points.length) + points.length) % points.length] as Point;
}

function unitNormal(a: Point, b: Point): { n: Point; len: number } {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len = Math.hypot(dx, dy);
  return { n: [dy / len, -dx / len], len };
}

function average(a: Point, b: Point): Point {
  const x = a[0] + b[0];
  const y = a[1] + b[1];
  const l = Math.hypot(x, y);
  return l < 1e-9 ? a : [x / l, y / l];
}

const SOFT_COS = Math.cos((CHAMFER_ANGLE_DEG * Math.PI) / 180);

/**
 * Builds the traversal ring. With `chamfer` on, each convex corner over 30 degrees is replaced by two
 * points joined by a `chamfer` edge. Soft corners (turn of 30 degrees or less, both edges walls) share
 * an averaged normal; every other corner keeps flat normals. `ring` must be a clean ccw ring.
 */
export function prepareRing(ring: readonly Point[], chamfer: boolean): PreparedRing {
  const n = ring.length;
  const dirs = ring.map((p, i) => {
    const q = at(ring, i + 1);
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
    return { dx: (q[0] - p[0]) / l, dy: (q[1] - p[1]) / l, len: l };
  });
  // Corner i joins edge i - 1 and edge i. Set-back along each wall at a sharp convex corner.
  const setback = ring.map((_, i) => {
    if (!chamfer) return 0;
    const a = dirs[(i + n - 1) % n]!;
    const b = dirs[i]!;
    const turn = Math.atan2(a.dx * b.dy - a.dy * b.dx, a.dx * b.dx + a.dy * b.dy);
    if (!(turn > (CHAMFER_ANGLE_DEG * Math.PI) / 180)) return 0;
    return Math.min(CHAMFER_SETBACK_M, 0.25 * a.len, 0.25 * b.len);
  });
  const points: Point[] = [];
  type Raw = { kind: "wall" | "chamfer"; seg: number };
  const raw: Raw[] = [];
  for (let i = 0; i < n; i++) {
    const p = ring[i] as Point;
    const d = dirs[i]!;
    const startShift = setback[i] as number;
    const endShift = setback[(i + 1) % n] as number;
    if (i === 0 || startShift > 0) {
      points.push([p[0] + d.dx * startShift, p[1] + d.dy * startShift]);
    }
    if (i > 0 && startShift > 0) raw.splice(raw.length, 0, { kind: "chamfer", seg: i });
    const q = at(ring, i + 1);
    if (i < n - 1 || endShift > 0) points.push([q[0] - d.dx * endShift, q[1] - d.dy * endShift]);
    raw.push({ kind: "wall", seg: i });
    if (i === n - 1 && endShift > 0) raw.push({ kind: "chamfer", seg: 0 });
  }
  const m = points.length;
  const flats = raw.map((r, k) => unitNormal(points[k] as Point, at(points, k + 1)));
  const edges: RingEdge[] = raw.map((r, k) => {
    const flat = (flats[k] as { n: Point; len: number }).n;
    const prev = raw[(k + m - 1) % m] as Raw;
    const next = raw[(k + 1) % m] as Raw;
    const pn = (flats[(k + m - 1) % m] as { n: Point }).n;
    const nn = (flats[(k + 1) % m] as { n: Point }).n;
    const softStart = r.kind === "wall" && prev.kind === "wall" && flat[0] * pn[0] + flat[1] * pn[1] >= SOFT_COS;
    const softEnd = r.kind === "wall" && next.kind === "wall" && flat[0] * nn[0] + flat[1] * nn[1] >= SOFT_COS;
    return {
      kind: r.kind,
      seg: r.seg,
      nStart: softStart ? average(flat, pn) : flat,
      nEnd: softEnd ? average(flat, nn) : flat,
      flat,
      length: (flats[k] as { len: number }).len,
    };
  });
  return { points, edges, segments: n };
}

/** The ring moved inward by `distance` with mitred corners, or null when the result is not a usable simple ring. */
export function insetPrepared(pr: PreparedRing, distance: number): Point[] | null {
  const m = pr.points.length;
  const out: Point[] = [];
  for (let k = 0; k < m; k++) {
    const p = pr.points[k] as Point;
    const a = (pr.edges[(k + m - 1) % m] as RingEdge).flat;
    const b = (pr.edges[k] as RingEdge).flat;
    const scale = distance / Math.max(0.3, 1 + a[0] * b[0] + a[1] * b[1]);
    out.push([p[0] - (a[0] + b[0]) * scale, p[1] - (a[1] + b[1]) * scale]);
  }
  if (signedArea(out) < 1 || isSelfIntersecting(out)) return null;
  return out;
}

export type TopPlan = {
  /** Where each wall's top row sits (same indexing as `points`). Equals `points` when not inset. */
  outer: Point[];
  /** Horizontal inset (m) of `outer` from the wall line; 0 when the band is vertical. */
  bandInset: number;
  /** Inner edge ring of the roof (F0 only), index-aligned with `outer`, or null. */
  inner: Point[] | null;
  /** The ring the flat cap covers. */
  cap: Point[];
};

/** Decides the wall-top ring and the roof rings for a facade level (0 full, 1 flat roofs, 2 simplest). */
export function planTop(pr: PreparedRing, level: 0 | 1 | 2): TopPlan {
  const plain: TopPlan = { outer: pr.points, bandInset: 0, inner: null, cap: pr.points };
  if (level !== 0) return plain;
  const outer = insetPrepared(pr, BAND_INSET_M);
  if (!outer) return plain;
  const inner = insetPrepared(pr, BAND_INSET_M + ROOF_EDGE_M);
  if (!inner) return { outer, bandInset: BAND_INSET_M, inner: null, cap: outer };
  return { outer, bandInset: BAND_INSET_M, inner, cap: inner };
}
