// Dijkstra over integer millimetres with a binary heap ordered by (distance, Junction_ID).
// Pure and deterministic: no I/O, no randomness.

/** The minimal graph shape needed: Junction IDs and undirected weighted Corridors. */
export type PathGraph = {
  junctions: ReadonlyMap<number, unknown>;
  corridors: readonly { a: number; b: number; lengthMm: number }[];
};

type Entry = { dist: number; id: number };

function less(p: Entry, q: Entry): boolean {
  return p.dist < q.dist || (p.dist === q.dist && p.id < q.id);
}

class MinHeap {
  private readonly items: Entry[] = [];

  get size(): number {
    return this.items.length;
  }

  push(e: Entry): void {
    const items = this.items;
    let i = items.length;
    items.push(e);
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (!less(e, items[parent]!)) break;
      items[i] = items[parent]!;
      i = parent;
    }
    items[i] = e;
  }

  pop(): Entry | undefined {
    const items = this.items;
    const top = items[0];
    const last = items.pop();
    if (top === undefined || last === undefined) return top;
    if (items.length === 0) return top;
    let i = 0;
    for (;;) {
      const l = 2 * i + 1;
      if (l >= items.length) break;
      const r = l + 1;
      const child = r < items.length && less(items[r]!, items[l]!) ? r : l;
      if (!less(items[child]!, last)) break;
      items[i] = items[child]!;
      i = child;
    }
    items[i] = last;
    return top;
  }
}

/**
 * Shortest distance in integer millimetres from `source` to every reachable Junction.
 * Corridors are undirected; self-loops never shorten a path; with parallel Corridors the
 * shortest wins. Unreachable Junctions are ABSENT from the returned Map (never Infinity).
 * The source maps to 0. If `source` is not a Junction of the graph, the Map is empty.
 */
export function shortestPathsMm(graph: PathGraph, source: number): Map<number, number> {
  const result = new Map<number, number>();
  if (!graph.junctions.has(source)) return result;

  const adj = new Map<number, { to: number; w: number }[]>();
  for (const c of graph.corridors) {
    if (c.a === c.b) continue;
    if (!graph.junctions.has(c.a) || !graph.junctions.has(c.b)) continue;
    let la = adj.get(c.a);
    if (!la) adj.set(c.a, (la = []));
    la.push({ to: c.b, w: c.lengthMm });
    let lb = adj.get(c.b);
    if (!lb) adj.set(c.b, (lb = []));
    lb.push({ to: c.a, w: c.lengthMm });
  }

  const best = new Map<number, number>([[source, 0]]);
  const done = new Set<number>();
  const heap = new MinHeap();
  heap.push({ dist: 0, id: source });
  while (heap.size > 0) {
    const { dist, id } = heap.pop()!;
    if (done.has(id)) continue;
    done.add(id);
    result.set(id, dist);
    for (const { to, w } of adj.get(id) ?? []) {
      if (done.has(to)) continue;
      const nd = dist + w;
      const known = best.get(to);
      if (known === undefined || nd < known) {
        best.set(to, nd);
        heap.push({ dist: nd, id: to });
      }
    }
  }
  return result;
}
