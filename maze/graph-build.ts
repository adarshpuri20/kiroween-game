// Kept_Way_Graph -> Junctions and Corridors (design.md, section 3).
// Pure: never mutates its inputs, no randomness, no clock, no I/O.

import type { WaySegment } from './clip';
import { polylineLengthMm } from './graph-types';
import type { GCorridor, GJunction, Graph, Pt, Vertex } from './graph-types';

type Edge = { u: number; v: number };

/**
 * Builds the graph from clipped way segments. `pos` maps OSM node IDs to Local_Plane
 * points already rounded with `round2`. Edges whose end nodes have no position are skipped.
 * `oneway` is never read; ways that share no node never connect.
 */
export function buildGraph(segments: readonly WaySegment[], pos: ReadonlyMap<number, Pt>): Graph {
  // Edge numbering: (way ID, segment order, position). Stable sort keeps segment order.
  const ordered = segments.map((s, i) => ({ s, i })).sort((p, q) => p.s.wayId - q.s.wayId || p.i - q.i);
  const edges: Edge[] = [];
  for (const { s } of ordered) {
    for (let k = 1; k < s.nodeIds.length; k++) {
      const u = s.nodeIds[k - 1]!;
      const v = s.nodeIds[k]!;
      if (u === v || !pos.has(u) || !pos.has(v)) continue;
      edges.push({ u, v });
    }
  }

  // Incident edge numbers per node, in edge-number order. Degree = list length.
  const incident = new Map<number, number[]>();
  const attach = (node: number, e: number): void => {
    const list = incident.get(node);
    if (list === undefined) incident.set(node, [e]);
    else list.push(e);
  };
  edges.forEach((e, n) => {
    attach(e.u, n);
    attach(e.v, n);
  });

  const nodeIds = [...incident.keys()].sort((a, b) => a - b);
  const junctions = new Map<number, GJunction>();
  const addJunction = (id: number): void => {
    const p = pos.get(id)!;
    junctions.set(id, { id, x: p.x, y: p.y });
  };
  for (const id of nodeIds) if (incident.get(id)!.length !== 2) addJunction(id);

  const used: boolean[] = edges.map(() => false);
  const corridors: GCorridor[] = [];
  const vertexOf = (id: number): Vertex => {
    const p = pos.get(id)!;
    return { x: p.x, y: p.y, osm: id };
  };

  // Follows unused edge `first` from `start` through Degree-2 non-Junction nodes.
  const trace = (start: number, first: number): void => {
    const vertices: Vertex[] = [vertexOf(start)];
    let edge = first;
    let from = start;
    for (;;) {
      used[edge] = true;
      const e = edges[edge]!;
      const cur = e.u === from ? e.v : e.u;
      vertices.push(vertexOf(cur));
      if (junctions.has(cur)) {
        corridors.push({ a: start, b: cur, vertices, lengthMm: polylineLengthMm(vertices) });
        return;
      }
      const next = incident.get(cur)!.find((n) => n !== edge)!;
      from = cur;
      edge = next;
    }
  };

  const traceFrom = (id: number): void => {
    for (const n of incident.get(id)!) if (!used[n]) trace(id, n);
  };

  for (const id of [...junctions.keys()].sort((a, b) => a - b)) traceFrom(id);

  // Closed loops of Degree-2 nodes: smallest node ID becomes the Junction.
  for (const id of nodeIds) {
    if (incident.get(id)!.some((n) => !used[n])) {
      addJunction(id);
      traceFrom(id);
    }
  }

  return { junctions, corridors };
}
