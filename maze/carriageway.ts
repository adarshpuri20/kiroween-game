// Carriageway pair detection (bugfix maze-dual-carriageway-and-wraps, design "Carriageway detection").
// Detection only: nothing is collapsed here. Pure: no randomness, no clock, no I/O, never mutates input.
// Needs `dir` from `annotateDirections` (maze/oneway.ts); corridors without a non-zero `dir` never pair.

import { buildCentreline } from './centreline';
import { type GCorridor, type Graph, type Vertex, polylineLengthMm } from './graph-types';
import { applyClusters } from './merge';
import { SHADOW_SAMPLE_M, STREET_WIDTH_M, distToPolyline, samplePolyline } from './shadow';

/** At least this share of each corridor's samples must lie within the street width of the other. */
export const CARRIAGEWAY_MIN_SHARE = 0.9;

/**
 * A detected pair. `a` and `b` index `graph.corridors`; `a` has the lower sort key.
 * `reversed` is true when corridor `b` runs against `a` in vertex order (the usual case for
 * opposed one-way carriageways: B' is B read backwards). `meanGapCm` is the mean sample gap
 * in integer centimetres.
 */
export type CarriagewayPair = { a: number; b: number; reversed: boolean; meanGapCm: number };

type Pt = readonly [number, number];
type Key = readonly [number, number, number, number, number];

const toPts = (c: GCorridor): Pt[] => c.vertices.map((v) => [v.x, v.y] as const);

/** Sort key of a corridor: (min end id, max end id, lengthMm, first vertex x, y). */
function keyOf(c: GCorridor): Key {
  const first = c.vertices[0]!;
  return [Math.min(c.a, c.b), Math.max(c.a, c.b), c.lengthMm, first.x, first.y];
}

function compareKeys(p: Key, q: Key): number {
  for (let i = 0; i < p.length; i++) if (p[i]! !== q[i]!) return p[i]! < q[i]! ? -1 : 1;
  return 0;
}

function sqCm(p: Pt, q: Pt): number {
  const dx = Math.round(p[0] * 100) - Math.round(q[0] * 100);
  const dy = Math.round(p[1] * 100) - Math.round(q[1] * 100);
  return dx * dx + dy * dy;
}

/** Gaps (integer cm) from each of `from`'s samples to `to`; null when under the share threshold. */
function sampleGaps(from: GCorridor, fromPts: readonly Pt[], toPts_: readonly Pt[]): number[] | null {
  const n = Math.max(3, Math.round(from.lengthMm / 1000 / SHADOW_SAMPLE_M));
  const gaps: number[] = [];
  let near = 0;
  for (const s of samplePolyline(fromPts, n)) {
    const d = distToPolyline(s, toPts_);
    if (d < STREET_WIDTH_M) near++;
    gaps.push(Math.round(d * 100));
  }
  return near >= CARRIAGEWAY_MIN_SHARE * n ? gaps : null;
}

type Cand = CarriagewayPair & { keyA: Key; keyB: Key };

function evaluate(ca: GCorridor, cb: GCorridor, ia: number, ib: number): Cand | null {
  if (ca.dir === undefined || ca.dir === 0 || cb.dir === undefined || cb.dir === 0) return null;
  const pa = toPts(ca);
  const pb = toPts(cb);
  const limitSq = (STREET_WIDTH_M * 100) ** 2;
  const sameWay = sqCm(pa[0]!, pb[0]!) + sqCm(pa[pa.length - 1]!, pb[pb.length - 1]!);
  const against = sqCm(pa[0]!, pb[pb.length - 1]!) + sqCm(pa[pa.length - 1]!, pb[0]!);
  const reversed = against < sameWay;
  const dirB = reversed ? -cb.dir : cb.dir;
  if (ca.dir * dirB !== -1) return null;
  const bStart = reversed ? pb[pb.length - 1]! : pb[0]!;
  const bEnd = reversed ? pb[0]! : pb[pb.length - 1]!;
  if (sqCm(pa[0]!, bStart) >= limitSq || sqCm(pa[pa.length - 1]!, bEnd) >= limitSq) return null;
  const ga = sampleGaps(ca, pa, pb);
  if (ga === null) return null;
  const gb = sampleGaps(cb, pb, pa);
  if (gb === null) return null;
  const total = ga.length + gb.length;
  const sum = ga.reduce((s, g) => s + g, 0) + gb.reduce((s, g) => s + g, 0);
  const keyA = keyOf(ca);
  const keyB = keyOf(cb);
  const swap = compareKeys(keyA, keyB) > 0;
  return swap
    ? { a: ib, b: ia, reversed, meanGapCm: Math.round(sum / total), keyA: keyB, keyB: keyA }
    : { a: ia, b: ib, reversed, meanGapCm: Math.round(sum / total), keyA, keyB };
}

/**
 * Carriageway pairs of the graph: two distinct corridors, both one-way (`dir` non-zero) in opposite
 * directions once B is oriented to A, each with at least 90% of its samples (every SHADOW_SAMPLE_M,
 * at least 3) strictly under STREET_WIDTH_M of the other, and both matched end pairs under
 * STREET_WIDTH_M apart. Qualifying pairs are taken greedily by (mean gap, key A, key B), one pair per
 * corridor, so the result does not depend on array order.
 */
export function detectCarriagewayPairs(graph: Graph): CarriagewayPair[] {
  const cands: Cand[] = [];
  const cs = graph.corridors;
  for (let i = 0; i < cs.length; i++) {
    for (let j = i + 1; j < cs.length; j++) {
      const c = evaluate(cs[i]!, cs[j]!, i, j);
      if (c !== null) cands.push(c);
    }
  }
  cands.sort(
    (p, q) => p.meanGapCm - q.meanGapCm || compareKeys(p.keyA, q.keyA) || compareKeys(p.keyB, q.keyB),
  );
  const used = new Set<number>();
  const out: CarriagewayPair[] = [];
  for (const c of cands) {
    if (used.has(c.a) || used.has(c.b)) continue;
    used.add(c.a);
    used.add(c.b);
    out.push({ a: c.a, b: c.b, reversed: c.reversed, meanGapCm: c.meanGapCm });
  }
  return out;
}

/**
 * Collapses every detected carriageway pair into one centreline corridor and returns a new graph.
 * The centreline runs along A (the lower-key corridor), is the average of A and B' (B oriented to A)
 * in integer centimetres, and has `dir` 0. The two start junctions and the two end junctions are
 * joined with `applyClusters(..., 'centroid')`; corridors A and B are removed. Pairs are
 * disjoint (one per corridor), so one pass handles all of them. With no pair the result is a copy.
 */
export function collapseCarriageways(graph: Graph): Graph {
  const pairs = detectCarriagewayPairs(graph);
  if (pairs.length === 0) {
    return {
      junctions: new Map([...graph.junctions].map(([id, j]) => [id, { ...j }])),
      corridors: graph.corridors.map((c) => ({ ...c, vertices: c.vertices.map((v) => ({ ...v })) })),
    };
  }
  const removed = new Set<number>();
  const added: GCorridor[] = [];
  const unions: [number, number][] = [];
  for (const p of pairs) {
    const ca = graph.corridors[p.a]!;
    const cb = graph.corridors[p.b]!;
    removed.add(p.a).add(p.b);
    const bVerts = p.reversed ? cb.vertices.slice().reverse() : cb.vertices;
    const bStart = p.reversed ? cb.b : cb.a;
    const bEnd = p.reversed ? cb.a : cb.b;
    unions.push([ca.a, bStart], [ca.b, bEnd]);
    const line = buildCentreline(ca.vertices, bVerts);
    const ja = graph.junctions.get(ca.a)!;
    const jb = graph.junctions.get(ca.b)!;
    const vertices: Vertex[] = line.slice();
    vertices[0] = { x: ja.x, y: ja.y, osm: ca.a };
    vertices[vertices.length - 1] = { x: jb.x, y: jb.y, osm: ca.b };
    added.push({ a: ca.a, b: ca.b, vertices, lengthMm: polylineLengthMm(vertices), dir: 0 });
  }
  const kept = graph.corridors.filter((_, i) => !removed.has(i));
  return applyClusters({ junctions: graph.junctions, corridors: [...kept, ...added] }, unions, 0, 'centroid')
    .graph;
}
