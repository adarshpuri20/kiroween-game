// Settle stage (spec maze-dual-carriageway-and-wraps, task 3.5): idempotence, no zero-length corridor, connectivity.

import { describe, expect, it } from "vitest";
import { detectCarriagewayPairs } from "../../maze/carriageway";
import { clipWays } from "../../maze/clip";
import { largestComponent } from "../../maze/components";
import { buildGraph } from "../../maze/graph-build";
import { type Graph, type Pt } from "../../maze/graph-types";
import { findClosePairs } from "../../maze/merge";
import { annotateDirections } from "../../maze/oneway";
import { CLOSE_JUNCTION_MERGE_M, resolveOptions } from "../../maze/options";
import { boundaryPredicate } from "../../maze/portals";
import { makeProjection } from "../../maze/projection";
import { selectWays } from "../../maze/select-ways";
import { settleGraph } from "../../maze/settle";
import { simplify } from "../../maze/simplify";
import type { OsmNode } from "../../maze/types";
import { GASLAMP_PRESET } from "./support/gaslamp";

const preset = GASLAMP_PRESET;
const opts = resolveOptions();
const keep = boundaryPredicate(preset.bbox);

function simplified(): Graph {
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
  return simplify(annotateDirections(buildGraph(segments, pos), selection.kept), opts, keep);
}

/** Number of connected components (union-find over junction ids). */
function components(g: Graph): number {
  const parent = new Map<number, number>();
  for (const id of g.junctions.keys()) parent.set(id, id);
  const find = (x: number): number => {
    while (parent.get(x) !== x) x = parent.get(x)!;
    return x;
  };
  for (const c of g.corridors) parent.set(find(c.a), find(c.b));
  return new Set([...g.junctions.keys()].map(find)).size;
}

const snapshot = (g: Graph): string =>
  JSON.stringify({ j: [...g.junctions.values()], c: g.corridors });

describe("settleGraph on Gaslamp", () => {
  const settled = settleGraph(simplified(), opts, keep);

  it("is idempotent", () => {
    expect(snapshot(settleGraph(settled, opts, keep))).toBe(snapshot(settled));
  });

  it("leaves no zero-length corridor", () => {
    for (const c of settled.corridors) expect(c.lengthMm).toBeGreaterThan(0);
  });

  it("stays connected: settling never splits a component or loses one", () => {
    expect(components(settled)).toBe(components(simplified()));
    expect(components(largestComponent(settled))).toBe(1);
    for (const c of settled.corridors) {
      expect(settled.junctions.has(c.a)).toBe(true);
      expect(settled.junctions.has(c.b)).toBe(true);
    }
  });

  it("has no carriageway pair and no junction pair under 12 m", () => {
    expect(detectCarriagewayPairs(settled)).toEqual([]);
    expect(findClosePairs(settled, CLOSE_JUNCTION_MERGE_M)).toEqual([]);
  });

  it("is deterministic", () => {
    expect(snapshot(settleGraph(simplified(), opts, keep))).toBe(snapshot(settled));
  });
});
