/**
 * Pure polygon helpers for the city pipeline (visual-city-shape task 5.3, Requirements 2.3, 3.3, 6.6).
 * A ring is an open list of [x, z] points in metres (the last point is not repeated). No Three.js,
 * no randomness, no side effects: every function returns the same output for the same input.
 */
import type { Ring } from "../../../maze/buildings-file";

export type { Ring };
export type Point = readonly [number, number];

/** Two vertices closer than this (metres) count as the same vertex. */
export const VERTEX_EPS = 1e-6;

/** Indexed read for callers that have already bounds-checked `i` (the project uses noUncheckedIndexedAccess). */
function pt(points: readonly Point[], i: number): Point {
  return points[i] as Point;
}

/** Twice-the-area shoelace sum; positive for counter-clockwise rings. */
function shoelace(ring: Ring): number {
  let sum = 0;
  for (let i = 0; i < ring.length; i++) {
    const [x0, y0] = pt(ring, i);
    const [x1, y1] = pt(ring, (i + 1) % ring.length);
    sum += x0 * y1 - x1 * y0;
  }
  return sum;
}

/** Signed area in m². Positive when the ring is counter-clockwise (x east, y north). */
export function signedArea(ring: Ring): number {
  return ring.length < 3 ? 0 : shoelace(ring) / 2;
}

export function ringArea(ring: Ring): number {
  return Math.abs(signedArea(ring));
}

export function isCounterClockwise(ring: Ring): boolean {
  return signedArea(ring) > 0;
}

/** Returns the ring counter-clockwise; a clockwise input is reversed, a ccw input is returned as is. */
export function orientCounterClockwise(ring: Ring): Ring {
  return signedArea(ring) < 0 ? [...ring].reverse() : ring;
}

/** Number of distinct vertices (within `eps`), regardless of order or repetition. */
export function distinctVertexCount(ring: Ring, eps = VERTEX_EPS): number {
  const kept: Point[] = [];
  for (const p of ring) {
    if (!kept.some((q) => Math.abs(q[0] - p[0]) <= eps && Math.abs(q[1] - p[1]) <= eps)) kept.push(p);
  }
  return kept.length;
}

function cross(o: Point, a: Point, b: Point): number {
  return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
}

function onSegment(a: Point, b: Point, p: Point): boolean {
  return (
    Math.min(a[0], b[0]) <= p[0] &&
    p[0] <= Math.max(a[0], b[0]) &&
    Math.min(a[1], b[1]) <= p[1] &&
    p[1] <= Math.max(a[1], b[1])
  );
}

/** Distance from `p` to the segment `a`-`b`. */
export function distanceToSegment(p: Point, a: Point, b: Point): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2));
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}

/** True when the closed segments `a`-`b` and `c`-`d` share at least one point (touching counts). */
export function segmentsIntersect(a: Point, b: Point, c: Point, d: Point): boolean {
  const d1 = cross(c, d, a);
  const d2 = cross(c, d, b);
  const d3 = cross(a, b, c);
  const d4 = cross(a, b, d);
  if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))) return true;
  if (d1 === 0 && onSegment(c, d, a)) return true;
  if (d2 === 0 && onSegment(c, d, b)) return true;
  if (d3 === 0 && onSegment(a, b, c)) return true;
  if (d4 === 0 && onSegment(a, b, d)) return true;
  return false;
}

/**
 * Point in polygon by the even-odd rule. A point on the boundary counts as inside, so a ring
 * contains its own vertices.
 */
export function pointInRing(p: Point, ring: Ring): boolean {
  let inside = false;
  const n = ring.length;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const a = pt(ring, j);
    const b = pt(ring, i);
    if (cross(a, b, p) === 0 && onSegment(a, b, p)) return true;
    if (a[1] > p[1] !== b[1] > p[1] && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) {
      inside = !inside;
    }
  }
  return inside;
}

/**
 * True when the ring is not a simple polygon: fewer than 3 distinct vertices, a repeated vertex,
 * two non-adjacent edges that touch or cross, or two adjacent edges that fold back over each other.
 */
export function isSelfIntersecting(ring: Ring): boolean {
  const n = ring.length;
  if (n < 3 || distinctVertexCount(ring) < n) return true;
  for (let i = 0; i < n; i++) {
    const a = pt(ring, i);
    const b = pt(ring, (i + 1) % n);
    for (let j = i + 1; j < n; j++) {
      const c = pt(ring, j);
      const d = pt(ring, (j + 1) % n);
      if (j === i + 1 || (i === 0 && j === n - 1)) {
        // Adjacent edges share one vertex. They overlap only when collinear and folded back.
        const shared = j === i + 1 ? b : a;
        const p = j === i + 1 ? a : b;
        const q = j === i + 1 ? d : c;
        if (cross(shared, p, q) === 0) {
          const dot = (p[0] - shared[0]) * (q[0] - shared[0]) + (p[1] - shared[1]) * (q[1] - shared[1]);
          if (dot > 0) return true;
        }
        continue;
      }
      if (segmentsIntersect(a, b, c, d)) return true;
    }
  }
  return false;
}

function simplifyRange(pts: readonly Point[], first: number, last: number, tol: number, keep: boolean[]): void {
  let worst = -1;
  let worstDist = tol;
  for (let i = first + 1; i < last; i++) {
    const d = distanceToSegment(pt(pts, i), pt(pts, first), pt(pts, last));
    if (d > worstDist) {
      worstDist = d;
      worst = i;
    }
  }
  if (worst < 0) return;
  keep[worst] = true;
  simplifyRange(pts, first, worst, tol, keep);
  simplifyRange(pts, worst, last, tol, keep);
}

/**
 * Douglas-Peucker simplification of a closed ring. Vertex 0 and the vertex farthest from it are
 * kept as anchors, and each half is simplified separately. Vertices keep their input order.
 * A ring with fewer than 4 points, or a tolerance of 0 or less, is returned unchanged. The result
 * never has fewer than 3 vertices.
 */
export function simplifyRing(ring: Ring, tolerance: number): Ring {
  const n = ring.length;
  if (n < 4 || !(tolerance > 0)) return ring;
  let far = 1;
  let farDist = -1;
  for (let i = 1; i < n; i++) {
    const d = Math.hypot(pt(ring, i)[0] - pt(ring, 0)[0], pt(ring, i)[1] - pt(ring, 0)[1]);
    if (d > farDist) {
      farDist = d;
      far = i;
    }
  }
  const keep = new Array<boolean>(n).fill(false);
  keep[0] = true;
  keep[far] = true;
  simplifyRange(ring, 0, far, tolerance, keep);
  // Second half wraps around: indices far..n-1 then back to 0.
  const tail: Point[] = [...ring.slice(far), pt(ring, 0)];
  const tailKeep = new Array<boolean>(tail.length).fill(false);
  tailKeep[0] = true;
  tailKeep[tail.length - 1] = true;
  simplifyRange(tail, 0, tail.length - 1, tolerance, tailKeep);
  for (let i = 1; i < tail.length - 1; i++) if (tailKeep[i]) keep[far + i] = true;
  const out = ring.filter((_, i) => keep[i]);
  return out.length >= 3 ? out : ring.slice(0, 3);
}
