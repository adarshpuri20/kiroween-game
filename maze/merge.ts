// Junction merging and short self-loop removal (one pass). Pure: never mutates its input.
// Requirements 6.3, 6.4, 6.5, 5.10.

import { type GCorridor, type GJunction, type Graph, type Vertex, polylineLengthMm } from './graph-types';

export type MergeResult = { graph: Graph; changed: boolean };

/**
 * One merge pass.
 * - Junctions closer than `mergeDistance` metres (compared as integer centimetres, strictly less)
 *   are joined by union-find; each cluster keeps its smallest ID and that member's position.
 * - Corridor ends are remapped; a remapped end vertex becomes `{x, y, osm: keptId}` and the length
 *   is recomputed.
 * - Every self-loop Corridor shorter than `mergeDistance` is dropped (including loops that
 *   existed before merging).
 * `changed` is true when a cluster had more than one member or a Corridor was dropped.
 */
export function mergeJunctions(graph: Graph, mergeDistance: number): MergeResult {
  const ids = [...graph.junctions.keys()].sort((p, q) => p - q);
  const mergeCm = Math.round(mergeDistance * 100);
  const mergeMm = Math.round(mergeDistance * 1000);
  const limitSq = mergeCm * mergeCm;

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
  const union = (p: number, q: number): void => {
    const rp = find(p);
    const rq = find(q);
    if (rp === rq) return;
    // Smallest ID is always the root, so the kept ID needs no extra lookup.
    if (rp < rq) parent.set(rq, rp);
    else parent.set(rp, rq);
  };

  const cm = ids.map((id) => {
    const j = graph.junctions.get(id)!;
    return { x: Math.round(j.x * 100), y: Math.round(j.y * 100) };
  });
  for (let i = 0; i < ids.length; i++) {
    for (let j = i + 1; j < ids.length; j++) {
      const dx = cm[i]!.x - cm[j]!.x;
      const dy = cm[i]!.y - cm[j]!.y;
      if (dx * dx + dy * dy < limitSq) union(ids[i]!, ids[j]!);
    }
  }

  let changed = false;
  const junctions = new Map<number, GJunction>();
  for (const id of ids) {
    if (find(id) === id) {
      const j = graph.junctions.get(id)!;
      junctions.set(id, { id: j.id, x: j.x, y: j.y });
    } else {
      changed = true;
    }
  }

  const corridors: GCorridor[] = [];
  for (const c of graph.corridors) {
    const a = find(c.a);
    const b = find(c.b);
    let vertices: Vertex[] = c.vertices.map((v) => ({ ...v }));
    let lengthMm = c.lengthMm;
    if (a !== c.a || b !== c.b) {
      const last = vertices.length - 1;
      if (a !== c.a) {
        const k = junctions.get(a)!;
        vertices[0] = { x: k.x, y: k.y, osm: a };
      }
      if (b !== c.b) {
        const k = junctions.get(b)!;
        vertices[last] = { x: k.x, y: k.y, osm: b };
      }
      lengthMm = polylineLengthMm(vertices);
    }
    if (a === b && lengthMm < mergeMm) {
      changed = true;
      continue;
    }
    corridors.push({ a, b, vertices, lengthMm });
  }

  return { graph: { junctions, corridors }, changed };
}
