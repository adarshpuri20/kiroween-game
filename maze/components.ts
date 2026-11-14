// Connected components and selection of the largest (Requirements 6.8, 6.9, 6.10, 6.13).
// Pure and deterministic: union-find over Corridor endpoints.

import type { GCorridor, GJunction, Graph } from './graph-types';

type Stats = { count: number; lengthMm: number; minId: number };

/**
 * Keeps the connected component with the most Junctions; ties go to the greatest total
 * Corridor length (integer mm), then to the component holding the smallest Junction_ID.
 * Junction and Corridor order are preserved. An empty graph is returned as an empty graph.
 */
export function largestComponent(graph: Graph): Graph {
  if (graph.junctions.size === 0) return { junctions: new Map(), corridors: [] };

  const parent = new Map<number, number>();
  for (const id of graph.junctions.keys()) parent.set(id, id);

  const find = (x: number): number => {
    let root = x;
    while (parent.get(root) !== root) root = parent.get(root)!;
    while (parent.get(x) !== root) {
      const next = parent.get(x)!;
      parent.set(x, root);
      x = next;
    }
    return root;
  };

  for (const c of graph.corridors) {
    if (!parent.has(c.a) || !parent.has(c.b)) continue;
    const ra = find(c.a);
    const rb = find(c.b);
    if (ra !== rb) parent.set(Math.max(ra, rb), Math.min(ra, rb));
  }

  const stats = new Map<number, Stats>();
  for (const id of graph.junctions.keys()) {
    const root = find(id);
    const s = stats.get(root);
    if (s) {
      s.count++;
      if (id < s.minId) s.minId = id;
    } else {
      stats.set(root, { count: 1, lengthMm: 0, minId: id });
    }
  }
  for (const c of graph.corridors) {
    if (!parent.has(c.a)) continue;
    const s = stats.get(find(c.a));
    if (s) s.lengthMm += c.lengthMm;
  }

  let bestRoot = -1;
  let best: Stats | undefined;
  for (const [root, s] of stats) {
    if (
      !best ||
      s.count > best.count ||
      (s.count === best.count &&
        (s.lengthMm > best.lengthMm || (s.lengthMm === best.lengthMm && s.minId < best.minId)))
    ) {
      best = s;
      bestRoot = root;
    }
  }

  const junctions = new Map<number, GJunction>();
  for (const [id, j] of graph.junctions) {
    if (find(id) === bestRoot) junctions.set(id, j);
  }
  const corridors: GCorridor[] = graph.corridors.filter(
    (c) => junctions.has(c.a) && junctions.has(c.b),
  );
  return { junctions, corridors };
}
