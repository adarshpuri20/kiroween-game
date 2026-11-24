// Junction merging and short self-loop removal (one pass). Pure: never mutates its input.
// Split into a pair finder and `applyClusters` so other steps (carriageway collapse) can reuse the rewire.
// Requirements 6.3, 6.4, 6.5, 5.10; bugfix 2.3, 3.3.

import { type GCorridor, type GJunction, type Graph, type Vertex, polylineLengthMm } from './graph-types';

export type MergeResult = { graph: Graph; changed: boolean };

/** Where a merged cluster sits: the smallest-ID member's position, or the integer-cm centroid. */
export type ClusterPosition = 'kept' | 'centroid';

/**
 * Pairs of Junction IDs closer than `distanceM` metres. Positions are compared as integer
 * centimetres and the test is strict (`<`). O(n^2) over IDs in ascending order, so the
 * output order is deterministic.
 */
export function findClosePairs(graph: Graph, distanceM: number): [number, number][] {
  const ids = [...graph.junctions.keys()].sort((p, q) => p - q);
  const limitCm = Math.round(distanceM * 100);
  const limitSq = limitCm * limitCm;
  const cm = ids.map((id) => {
    const j = graph.junctions.get(id)!;
    return { x: Math.round(j.x * 100), y: Math.round(j.y * 100) };
  });
  const pairs: [number, number][] = [];
  for (let i = 0; i < ids.length; i++) {
    for (let j = i + 1; j < ids.length; j++) {
      const dx = cm[i]!.x - cm[j]!.x;
      const dy = cm[i]!.y - cm[j]!.y;
      if (dx * dx + dy * dy < limitSq) pairs.push([ids[i]!, ids[j]!]);
    }
  }
  return pairs;
}

/**
 * Joins the Junctions named in `unionPairs` (union-find, transitive; the smallest ID of a
 * cluster is its root and survives) and rewires the Corridors.
 * - `'kept'`: the root keeps its own position; only remapped ends change vertex.
 * - `'centroid'`: a cluster of more than one member sits at `round(sumCm / n) / 100` per axis
 *   (integer sums, so member order is irrelevant) and every end vertex of a clustered Junction moves.
 * - A moved end vertex becomes `{x, y, osm: rootId}` and `lengthMm` is recomputed.
 * - A self-loop shorter than `dropLoopBelowMm`, or of length 0, is dropped (including loops that
 *   existed before). A longer loop stays.
 * `changed` is true when a cluster had more than one member or a Corridor was dropped.
 */
export function applyClusters(
  graph: Graph,
  unionPairs: readonly (readonly [number, number])[],
  dropLoopBelowMm: number,
  position: ClusterPosition = 'kept',
): MergeResult {
  const ids = [...graph.junctions.keys()].sort((p, q) => p - q);

  const parent = new Map<number, number>();
  for (const id of ids) parent.set(id, id);
  const find = (id: number): number => {
    let root = id;
    while (parent.get(root) !== root) root = parent.get(root)!;
    let cur = id;
    while (parent.get(cur) !== root) {
      const next = parent.get(cur)!;
      parent.set(cur, root);
      cur = next;
    }
    return root;
  };
  for (const [p, q] of unionPairs) {
    if (!parent.has(p) || !parent.has(q)) continue;
    const rp = find(p);
    const rq = find(q);
    if (rp === rq) continue;
    // Smallest ID is always the root, so the kept ID needs no extra lookup.
    if (rp < rq) parent.set(rq, rp);
    else parent.set(rp, rq);
  }

  const size = new Map<number, number>();
  const sumCm = new Map<number, { x: number; y: number }>();
  for (const id of ids) {
    const r = find(id);
    const j = graph.junctions.get(id)!;
    size.set(r, (size.get(r) ?? 0) + 1);
    const s = sumCm.get(r) ?? { x: 0, y: 0 };
    s.x += Math.round(j.x * 100);
    s.y += Math.round(j.y * 100);
    sumCm.set(r, s);
  }

  let changed = false;
  const junctions = new Map<number, GJunction>();
  for (const id of ids) {
    if (find(id) === id) {
      const j = graph.junctions.get(id)!;
      const n = size.get(id)!;
      if (position === 'centroid' && n > 1) {
        const s = sumCm.get(id)!;
        junctions.set(id, { id, x: Math.round(s.x / n) / 100, y: Math.round(s.y / n) / 100 });
      } else {
        junctions.set(id, { id: j.id, x: j.x, y: j.y });
      }
    } else {
      changed = true;
    }
  }

  const moves = (original: number, root: number): boolean =>
    position === 'centroid' ? size.get(root)! > 1 : root !== original;

  const corridors: GCorridor[] = [];
  for (const c of graph.corridors) {
    const a = find(c.a);
    const b = find(c.b);
    const vertices: Vertex[] = c.vertices.map((v) => ({ ...v }));
    let lengthMm = c.lengthMm;
    const moveA = moves(c.a, a);
    const moveB = moves(c.b, b);
    if (moveA || moveB) {
      if (moveA) {
        const k = junctions.get(a)!;
        vertices[0] = { x: k.x, y: k.y, osm: a };
      }
      if (moveB) {
        const k = junctions.get(b)!;
        vertices[vertices.length - 1] = { x: k.x, y: k.y, osm: b };
      }
      lengthMm = polylineLengthMm(vertices);
    }
    if (a === b && (lengthMm < dropLoopBelowMm || lengthMm === 0)) {
      changed = true;
      continue;
    }
    const out: GCorridor = { a, b, vertices, lengthMm };
    // Orientation (a to b) is unchanged by a merge, so `dir` is copied as is.
    if (c.dir !== undefined) out.dir = c.dir;
    corridors.push(out);
  }

  return { graph: { junctions, corridors }, changed };
}

/**
 * One merge pass: Junctions closer than `mergeDistance` metres (strict, integer cm) are joined and
 * self-loops shorter than `mergeDistance` are dropped. Default position `'kept'` is the behaviour
 * `simplify` relies on and is unchanged.
 */
export function mergeJunctions(
  graph: Graph,
  mergeDistance: number,
  position: ClusterPosition = 'kept',
): MergeResult {
  return applyClusters(
    graph,
    findClosePairs(graph, mergeDistance),
    Math.round(mergeDistance * 1000),
    position,
  );
}
