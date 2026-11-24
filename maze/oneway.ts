// One-way annotation: sets `GCorridor.dir` from the `oneway` tag of the kept ways.
// Pure: never mutates its inputs, no randomness, no clock, no I/O.
// Used only by the carriageway collapse (design.md, "Carriageway detection"); never serialised.

import type { GCorridor, Graph } from './graph-types';
import type { OsmWay } from './types';

/** Direction of travel along a way's node order: 1 forward, -1 reversed, 0 two-way. */
export function onewayDirection(way: OsmWay): 1 | -1 | 0 {
  const value = way.tags?.['oneway'];
  if (value === 'yes' || value === 'true' || value === '1') return 1;
  if (value === '-1') return -1;
  return 0;
}

function pairKey(u: number, v: number): string {
  return u < v ? `${u},${v}` : `${v},${u}`;
}

/**
 * Directed node pairs of the kept ways, keyed by the pair with the smaller node ID first.
 * Value 1 means one-way from the smaller to the larger ID, -1 the other way, 0 two-way
 * (a two-way way, or ways that disagree, over the same node pair).
 */
function directedPairs(ways: readonly OsmWay[]): Map<string, 1 | -1 | 0> {
  const pairs = new Map<string, 1 | -1 | 0>();
  for (const way of ways) {
    const d = onewayDirection(way);
    for (let k = 1; k < way.nodes.length; k++) {
      const u = way.nodes[k - 1]!;
      const v = way.nodes[k]!;
      if (u === v) continue;
      const key = pairKey(u, v);
      const here = d === 0 ? 0 : u < v ? d : (-d as 1 | -1);
      const seen = pairs.get(key);
      pairs.set(key, seen === undefined || seen === here ? here : 0);
    }
  }
  return pairs;
}

/** 1 / -1 when every edge of the corridor is one-way in / against vertex order, else 0. */
function corridorDir(c: GCorridor, pairs: ReadonlyMap<string, 1 | -1 | 0>): 1 | -1 | 0 {
  let result: 1 | -1 | 0 | undefined;
  for (let k = 1; k < c.vertices.length; k++) {
    const u = c.vertices[k - 1]!.osm;
    const v = c.vertices[k]!.osm;
    if (u === undefined || v === undefined) return 0;
    const stored = pairs.get(pairKey(u, v));
    if (stored === undefined || stored === 0) return 0;
    const along = u < v ? stored : (-stored as 1 | -1);
    if (result !== undefined && result !== along) return 0;
    result = along;
  }
  return result ?? 0;
}

/** Returns a copy of the graph with `dir` set on every corridor. Call before any merge. */
export function annotateDirections(graph: Graph, ways: readonly OsmWay[]): Graph {
  const pairs = directedPairs(ways);
  return {
    junctions: graph.junctions,
    corridors: graph.corridors.map((c) => ({ ...c, dir: corridorDir(c, pairs) })),
  };
}
