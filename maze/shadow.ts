// Shadow rule (characters-feel-world, Requirement 25): one bone row per drawn street.
// Pure: no randomness, no clock, no I/O. The result does not depend on the input order.

import type { Corridor } from './types';

/**
 * Width of the drawn street ribbon (metres). This is a copy of STREET_WIDTH in
 * game/render3d/city/strip.ts: maze/ must not import from game/. A test pins the two equal.
 */
export const STREET_WIDTH_M = 22;

/**
 * Two centrelines closer than the street width sit inside one drawn street ribbon, so a player
 * on one corridor sees the other corridor's bones as reachable. Measured on the built-in stage
 * (docs/p2-bones-investigation.md): the pair is 10.7 to 11.1 m apart (mean 10.9 m), well inside 22 m. Two real streets one city block apart
 * are 40 m or more apart and stay outside. The bound is strict: centrelines exactly 22 m apart
 * only touch at the ribbon edges.
 */
export const SHADOW_MAX_GAP_M = STREET_WIDTH_M;

/** At least this share of a corridor's samples must lie within the gap of the shadowing corridor. */
export const SHADOW_MIN_SHARE = 0.6;

/** Spacing (metres) of the samples taken along a corridor. */
export const SHADOW_SAMPLE_M = 4;

/** Minimum number of samples per corridor. */
const MIN_SAMPLES = 3;

type Pt = readonly [number, number];

type Box = { minX: number; minY: number; maxX: number; maxY: number };

function boxOf(points: readonly Pt[]): Box {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const [x, y] of points) {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
  return { minX, minY, maxX, maxY };
}

function boxesFarApart(a: Box, b: Box, gap: number): boolean {
  return (
    a.maxX + gap < b.minX || b.maxX + gap < a.minX || a.maxY + gap < b.minY || b.maxY + gap < a.minY
  );
}

/** `n` points spread evenly along the polyline, at the middle of n equal parts of its length. */
export function samplePolyline(polyline: readonly Pt[], n: number): Pt[] {
  const cum: number[] = [0];
  for (let i = 1; i < polyline.length; i++) {
    const a = polyline[i - 1]!;
    const b = polyline[i]!;
    cum.push(cum[i - 1]! + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const total = cum[cum.length - 1]!;
  const out: Pt[] = [];
  let seg = 1;
  for (let k = 0; k < n; k++) {
    const d = ((k + 0.5) / n) * total;
    while (seg < polyline.length - 1 && cum[seg]! < d) seg++;
    const a = polyline[seg - 1]!;
    const b = polyline[seg]!;
    const segLen = cum[seg]! - cum[seg - 1]!;
    const t = segLen > 0 ? (d - cum[seg - 1]!) / segLen : 0;
    out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
  }
  return out;
}

function distToSegment(p: Pt, a: Pt, b: Pt): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len2 = dx * dx + dy * dy;
  const t = len2 > 0 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2)) : 0;
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}

export function distToPolyline(p: Pt, polyline: readonly Pt[]): number {
  let best = Infinity;
  for (let i = 1; i < polyline.length; i++) {
    const d = distToSegment(p, polyline[i - 1]!, polyline[i]!);
    if (d < best) best = d;
  }
  return best;
}

function sharesJunction(a: Corridor, b: Corridor): boolean {
  return a.from === b.from || a.from === b.to || a.to === b.from || a.to === b.to;
}

/**
 * IDs of corridors that run inside the drawn street of a longer corridor and so get no treats.
 * Corridors are visited by length descending, then ID. A corridor that is not yet shadowed
 * shadows each later corridor that shares no junction with it and has at least SHADOW_MIN_SHARE
 * of its samples (every SHADOW_SAMPLE_M metres, at least 3) closer than SHADOW_MAX_GAP_M to it.
 * A shadowed corridor shadows nothing itself.
 */
export function shadowedCorridors(corridors: readonly Corridor[]): ReadonlySet<string> {
  const order = [...corridors].sort((a, b) =>
    b.length !== a.length ? b.length - a.length : a.id < b.id ? -1 : a.id > b.id ? 1 : 0,
  );
  const boxes = order.map((c) => boxOf(c.polyline));
  const shadowed = new Set<string>();
  for (let i = 0; i < order.length; i++) {
    const owner = order[i]!;
    if (shadowed.has(owner.id)) continue;
    for (let j = i + 1; j < order.length; j++) {
      const other = order[j]!;
      if (shadowed.has(other.id) || sharesJunction(owner, other)) continue;
      if (boxesFarApart(boxes[i]!, boxes[j]!, SHADOW_MAX_GAP_M)) continue;
      const n = Math.max(MIN_SAMPLES, Math.round(other.length / SHADOW_SAMPLE_M));
      const samples = samplePolyline(other.polyline, n);
      let near = 0;
      for (const s of samples) if (distToPolyline(s, owner.polyline) < SHADOW_MAX_GAP_M) near++;
      if (near >= SHADOW_MIN_SHARE * samples.length) shadowed.add(other.id);
    }
  }
  return shadowed;
}
