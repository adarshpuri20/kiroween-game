// Dissolving of Degree-2 Junctions (one pass). Pure: never mutates its input.
// Requirements 6.6, 5.2, 5.6.

import { polylineLengthMm } from './graph-types';
import type { GCorridor, GJunction, Graph, Vertex } from './graph-types';

type Item = { index: number; c: GCorridor };

/** The corridor oriented so that it runs from `from` to its other end (self-loops are never passed in). */
function startingAt(c: GCorridor, from: number): GCorridor {
  if (c.a === from) return c;
  const reversed: GCorridor = { a: c.b, b: c.a, vertices: [...c.vertices].reverse(), lengthMm: c.lengthMm };
  if (c.dir !== undefined) reversed.dir = c.dir === 0 ? 0 : (-c.dir as 1 | -1);
  return reversed;
}

function replaceIn(list: Item[] | undefined, remove: readonly Item[], add: Item): Item[] {
  const kept = (list ?? []).filter((it) => !remove.includes(it));
  kept.push(add);
  return kept;
}

/**
 * Dissolve every Junction of Degree 2 whose two Corridor ends belong to two different Corridors,
 * smallest Junction_ID first. A Junction whose only Corridor is a self-loop is kept.
 * `changed` is true when at least one Junction was dissolved.
 */
export function dissolve(graph: Graph): { graph: Graph; changed: boolean } {
  const items: (Item | undefined)[] = graph.corridors.map((c, index) => ({ index, c }));
  const incident = new Map<number, Item[]>();
  for (const it of items) {
    if (!it) continue;
    for (const end of it.c.a === it.c.b ? [it.c.a] : [it.c.a, it.c.b]) {
      const list = incident.get(end);
      if (list) list.push(it);
      else incident.set(end, [it]);
    }
  }

  const removed = new Set<number>();
  const ids = [...graph.junctions.keys()].sort((x, y) => x - y);
  for (const id of ids) {
    const list = incident.get(id);
    if (!list || list.length !== 2) continue;
    const [p, q] = list[0]!.index < list[1]!.index ? [list[0]!, list[1]!] : [list[1]!, list[0]!];
    // Each of the two Corridors must contribute exactly one end (no self-loop).
    if (p.c.a === p.c.b || q.c.a === q.c.b) continue;

    const first = startingAt(p.c, p.c.a === id ? p.c.b : p.c.a); // ends at id
    const second = startingAt(q.c, id); // starts at id
    const vertices: Vertex[] = [...first.vertices, ...second.vertices.slice(1)];
    const joined: GCorridor = { a: first.a, b: second.b, vertices, lengthMm: polylineLengthMm(vertices) };
    if (first.dir !== undefined || second.dir !== undefined) {
      joined.dir = first.dir === second.dir ? first.dir : 0;
    }

    const merged: Item = { index: p.index, c: joined };
    items[p.index] = merged;
    items[q.index] = undefined;
    removed.add(id);
    incident.delete(id);
    for (const end of new Set([joined.a, joined.b])) {
      incident.set(end, replaceIn(incident.get(end), [p, q], merged));
    }
  }

  if (removed.size === 0) return { graph, changed: false };

  const junctions = new Map<number, GJunction>();
  for (const [id, j] of graph.junctions) if (!removed.has(id)) junctions.set(id, j);
  const corridors = items.filter((it): it is Item => it !== undefined).map((it) => it.c);
  return { graph: { junctions, corridors }, changed: true };
}
