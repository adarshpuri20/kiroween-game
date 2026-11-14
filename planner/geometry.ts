// Pure geometry for the planner and the Simulation. Local_Plane: x east, y north.
import type { Corridor } from "../maze/types";
import type { Vec } from "./types";

type Point = readonly [number, number];

const ORIGIN: Point = [0, 0];

function pt(polyline: readonly Point[], i: number): Point {
  return polyline[i] ?? ORIGIN;
}

function num(values: readonly number[], i: number): number {
  return values[i] ?? 0;
}

/** Unit vector of (dx, dy). Returns the zero vector when the length is 0. */
export function unit(dx: number, dy: number): Vec {
  const len = Math.hypot(dx, dy);
  if (len === 0) return { x: 0, y: 0 };
  return { x: dx / len, y: dy / len };
}

export function dot(a: Vec, b: Vec): number {
  return a.x * b.x + a.y * b.y;
}

/** Cosine of the angle between two unit vectors, clamped to [-1, 1]. */
export function cosAngle(a: Vec, b: Vec): number {
  return Math.max(-1, Math.min(1, dot(a, b)));
}

/** Angle in degrees, 0 to 180, between two unit vectors. */
export function angleDegrees(a: Vec, b: Vec): number {
  return (Math.acos(cosAngle(a, b)) * 180) / Math.PI;
}

function segmentUnit(p: Point, q: Point): Vec {
  return unit(q[0] - p[0], q[1] - p[1]);
}

function isZeroSegment(p: Point, q: Point): boolean {
  return p[0] === q[0] && p[1] === q[1];
}

/** Direction of the first non-zero segment, leaving the start Junction. */
export function startHeading(polyline: readonly Point[]): Vec {
  for (let i = 0; i + 1 < polyline.length; i++) {
    const p = pt(polyline, i);
    const q = pt(polyline, i + 1);
    if (!isZeroSegment(p, q)) return segmentUnit(p, q);
  }
  return { x: 0, y: 0 };
}

/** Reverse of the direction of the last non-zero segment, leaving the end Junction. */
export function endHeading(polyline: readonly Point[]): Vec {
  for (let j = polyline.length - 1; j >= 1; j--) {
    const p = pt(polyline, j - 1);
    const q = pt(polyline, j);
    if (!isZeroSegment(p, q)) return segmentUnit(q, p);
  }
  return { x: 0, y: 0 };
}

/** Cumulative polyline lengths: cum[i] is the arc length up to point i; cum[0] = 0. */
export function cumulativeLengths(polyline: readonly Point[]): number[] {
  const cum: number[] = [0];
  for (let i = 1; i < polyline.length; i++) {
    const p = pt(polyline, i - 1);
    const q = pt(polyline, i);
    cum.push(num(cum, i - 1) + Math.hypot(q[0] - p[0], q[1] - p[1]));
  }
  return cum;
}

/** Point at arc length `s` along the polyline. `s` is clamped to [0, total]. */
export function interpolate(polyline: readonly Point[], cum: readonly number[], s: number): Vec {
  const n = polyline.length;
  const first = pt(polyline, 0);
  if (n <= 1 || s <= 0) return { x: first[0], y: first[1] };
  const last = pt(polyline, n - 1);
  if (s >= num(cum, n - 1)) return { x: last[0], y: last[1] };
  let i = 1;
  while (i < n - 1 && num(cum, i) < s) i++;
  const segLen = num(cum, i) - num(cum, i - 1);
  const t = segLen === 0 ? 0 : (s - num(cum, i - 1)) / segLen;
  const p = pt(polyline, i - 1);
  const q = pt(polyline, i);
  return { x: p[0] + (q[0] - p[0]) * t, y: p[1] + (q[1] - p[1]) * t };
}

/**
 * Unit Heading of travel at distance `d` (Corridor length units) in direction `dir`.
 * dir +1: the segment whose range [a, b) holds the arc position, the last non-zero segment at the end.
 * dir -1: the reverse of the segment whose range (a, b] holds it, the first non-zero segment at 0.
 */
export function headingAt(corridor: Corridor, d: number, dir: 1 | -1): Vec {
  const pl = corridor.polyline;
  const cum = cumulativeLengths(pl);
  const total = num(cum, cum.length - 1);
  const s = corridor.length > 0 ? (d * total) / corridor.length : 0;
  const n = pl.length;
  let found = -1;
  if (dir === 1) {
    for (let i = 0; i + 1 < n; i++) {
      if (isZeroSegment(pt(pl, i), pt(pl, i + 1))) continue;
      if (found === -1 || num(cum, i) <= s) found = i;
      if (num(cum, i + 1) > s) break;
    }
    if (found === -1) return { x: 0, y: 0 };
    return segmentUnit(pt(pl, found), pt(pl, found + 1));
  }
  for (let i = n - 2; i >= 0; i--) {
    if (isZeroSegment(pt(pl, i), pt(pl, i + 1))) continue;
    if (found === -1 || num(cum, i + 1) >= s) found = i;
    if (num(cum, i) < s) break;
  }
  if (found === -1) return { x: 0, y: 0 };
  return segmentUnit(pt(pl, found + 1), pt(pl, found));
}
