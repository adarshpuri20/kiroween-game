// Internal graph types shared by graph-build, dead-ends, merge, dissolve, simplify and components.
// Pure: no I/O, no randomness.

import { round3, toMm } from './projection';

export type Pt = { x: number; y: number };
/** `osm` is the OSM node ID of the vertex; set on every vertex, including both ends. */
export type Vertex = Pt & { osm?: number };
export type GJunction = { id: number; x: number; y: number };
/**
 * `a` and `b` are Junction IDs, `vertices` run from a to b, `lengthMm` is an integer.
 * `dir` is internal and never serialised: 1 when every edge is one-way in vertex order,
 * -1 when one-way against it, 0 for two-way or mixed; absent before `annotateDirections`.
 */
export type GCorridor = { a: number; b: number; vertices: Vertex[]; lengthMm: number; dir?: 1 | -1 | 0 };
export type Graph = { junctions: Map<number, GJunction>; corridors: GCorridor[] };

/** Integer millimetres of `round3(sum of segment lengths)` over already-rounded vertices. */
export function polylineLengthMm(vertices: readonly Pt[]): number {
  let sum = 0;
  for (let i = 1; i < vertices.length; i++) {
    const p = vertices[i - 1]!;
    const q = vertices[i]!;
    sum += Math.hypot(q.x - p.x, q.y - p.y);
  }
  return toMm(round3(sum));
}

/** Degree of each Junction; a self-loop counts 2. */
export function junctionDegrees(graph: Graph): Map<number, number> {
  const deg = new Map<number, number>();
  for (const id of graph.junctions.keys()) deg.set(id, 0);
  for (const c of graph.corridors) {
    deg.set(c.a, (deg.get(c.a) ?? 0) + 1);
    deg.set(c.b, (deg.get(c.b) ?? 0) + 1);
  }
  return deg;
}
