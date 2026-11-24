// Test-side rebuild of the generator's settled graph (the graph after `settleGraph`, before the largest-component cut),
// so tests can settle it a second time. Mirrors the first half of `generateMazeDetailed` in maze/generate.ts.
import { clipWays } from "../../../maze/clip";
import { buildGraph } from "../../../maze/graph-build";
import type { Graph, Pt } from "../../../maze/graph-types";
import { annotateDirections } from "../../../maze/oneway";
import { resolveOptions } from "../../../maze/options";
import { boundaryPredicate } from "../../../maze/portals";
import { makeProjection } from "../../../maze/projection";
import { selectWays } from "../../../maze/select-ways";
import { settleGraph } from "../../../maze/settle";
import { simplify } from "../../../maze/simplify";
import type { GeneratorOptions, OsmNode, Preset } from "../../../maze/types";

export type Settled = { graph: Graph; opts: GeneratorOptions; keepStart: (p: { x: number; y: number }) => boolean };

export function settledGraph(preset: Preset): Settled {
  const opts = resolveOptions(undefined);
  const selection = selectWays(preset.extract.ways);
  const segments = clipWays(selection.kept, preset.extract.nodes, preset.bbox);
  const projection = makeProjection(preset.bbox);
  const byId = new Map<number, OsmNode>();
  for (const n of preset.extract.nodes) if (!byId.has(n.id)) byId.set(n.id, n);
  const pos = new Map<number, Pt>();
  for (const s of segments) {
    for (const id of s.nodeIds) {
      const n = byId.get(id);
      if (n !== undefined && !pos.has(id) && n.lat !== undefined && n.lon !== undefined) {
        pos.set(id, projection.project(n.lat, n.lon));
      }
    }
  }
  const keepStart = boundaryPredicate(preset.bbox);
  const annotated = annotateDirections(buildGraph(segments, pos), selection.kept);
  const graph = settleGraph(simplify(annotated, opts, keepStart), opts, keepStart);
  return { graph, opts, keepStart };
}

/** Canonical, order-independent text of a graph, for equality checks. */
export function graphKey(g: Graph): string {
  const js = [...g.junctions.values()].sort((a, b) => a.id - b.id).map((j) => [j.id, j.x, j.y]);
  const cs = g.corridors
    .map((c) => JSON.stringify([c.a, c.b, c.lengthMm, c.dir ?? null, c.vertices.map((v) => [v.x, v.y, v.osm ?? null])]))
    .sort();
  return JSON.stringify([js, cs]);
}
