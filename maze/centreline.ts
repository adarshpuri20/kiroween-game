// Centreline geometry for a collapsed carriageway pair (bugfix maze-dual-carriageway-and-wraps,
// design "Centreline construction"). Pure: no randomness, no clock, no I/O, never mutates input.

import type { Vertex } from './graph-types';

/** Collinear points within this distance (metres) of the simplified line are dropped. */
export const CENTRELINE_SIMPLIFY_M = 0.5;

/** Spacing (metres) of the arc-fraction samples. */
export const CENTRELINE_SAMPLE_M = 4;

type Pt = readonly [number, number];

const cm = (v: number): number => Math.round(v * 100);

/** Point at arc fraction `t` (0..1) along the polyline, as unrounded metres. */
function pointAtFraction(pts: readonly Pt[], cum: readonly number[], t: number): Pt {
  const total = cum[cum.length - 1]!;
  if (total <= 0) return pts[0]!;
  const d = t * total;
  let seg = 1;
  while (seg < pts.length - 1 && cum[seg]! < d) seg++;
  const a = pts[seg - 1]!;
  const b = pts[seg]!;
  const segLen = cum[seg]! - cum[seg - 1]!;
  const u = segLen > 0 ? Math.min(1, Math.max(0, (d - cum[seg - 1]!) / segLen)) : 0;
  return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
}

function cumulative(pts: readonly Pt[]): number[] {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) {
    cum.push(cum[i - 1]! + Math.hypot(pts[i]![0] - pts[i - 1]![0], pts[i]![1] - pts[i - 1]![1]));
  }
  return cum;
}

/** Distance from `p` to the segment `a`-`b` (to `a` when the segment has no length). */
function distToSegment(p: Pt, a: Pt, b: Pt): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len2 = dx * dx + dy * dy;
  const t = len2 > 0 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2)) : 0;
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}

/** Douglas-Peucker; keeps both ends. Ties on the farthest point take the lowest index. */
export function douglasPeucker(pts: readonly Pt[], toleranceM: number): Pt[] {
  if (pts.length <= 2) return pts.slice();
  const keep = new Array<boolean>(pts.length).fill(false);
  keep[0] = true;
  keep[pts.length - 1] = true;
  const stack: [number, number][] = [[0, pts.length - 1]];
  while (stack.length > 0) {
    const [lo, hi] = stack.pop()!;
    let worst = -1;
    let worstD = toleranceM;
    for (let i = lo + 1; i < hi; i++) {
      const d = distToSegment(pts[i]!, pts[lo]!, pts[hi]!);
      if (d > worstD) {
        worstD = d;
        worst = i;
      }
    }
    if (worst >= 0) {
      keep[worst] = true;
      stack.push([lo, worst], [worst, hi]);
    }
  }
  return pts.filter((_, i) => keep[i]);
}

/**
 * Centreline of two opposed carriageways. `a` is the lower-key corridor, `b` is already oriented
 * to run the same way as `a`. Samples `N = max(2, ceil(max(lenA, lenB) / 4) + 1)` arc fractions,
 * averages the two polylines in integer centimetres, then simplifies at 0.5 m. Both ends are the
 * averaged ends; the caller replaces them with the junction positions. Interior vertices take the
 * `osm` of the nearest vertex of `a`.
 */
export function buildCentreline(a: readonly Vertex[], b: readonly Vertex[]): Vertex[] {
  const pa: Pt[] = a.map((v) => [v.x, v.y]);
  const pb: Pt[] = b.map((v) => [v.x, v.y]);
  const ca = cumulative(pa);
  const cb = cumulative(pb);
  const longest = Math.max(ca[ca.length - 1]!, cb[cb.length - 1]!);
  const n = Math.max(2, Math.ceil(longest / CENTRELINE_SAMPLE_M) + 1);
  const mid: Pt[] = [];
  for (let k = 0; k < n; k++) {
    const t = k / (n - 1);
    const p = pointAtFraction(pa, ca, t);
    const q = pointAtFraction(pb, cb, t);
    mid.push([Math.round((cm(p[0]) + cm(q[0])) / 2) / 100, Math.round((cm(p[1]) + cm(q[1])) / 2) / 100]);
  }
  const simple = douglasPeucker(mid, CENTRELINE_SIMPLIFY_M);
  return simple.map(([x, y], i): Vertex => {
    if (i === 0 || i === simple.length - 1) return { x, y };
    let best = 0;
    let bestD = Infinity;
    for (let j = 0; j < a.length; j++) {
      const d = (cm(a[j]!.x) - cm(x)) ** 2 + (cm(a[j]!.y) - cm(y)) ** 2;
      if (d < bestD) {
        bestD = d;
        best = j;
      }
    }
    return { x, y, osm: a[best]!.osm ?? 0 };
  });
}
