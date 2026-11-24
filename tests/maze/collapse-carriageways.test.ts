// Carriageway collapse (spec maze-dual-carriageway-and-wraps, task 3.4). Not wired into the pipeline yet.

import { describe, expect, it } from "vitest";
import { collapseCarriageways, detectCarriagewayPairs } from "../../maze/carriageway";
import { buildCentreline, douglasPeucker } from "../../maze/centreline";
import { clipWays } from "../../maze/clip";
import { assignCorridorIds } from "../../maze/corridor-ids";
import { buildGraph } from "../../maze/graph-build";
import { type GCorridor, type Graph, type Pt, polylineLengthMm } from "../../maze/graph-types";
import { annotateDirections } from "../../maze/oneway";
import { resolveOptions } from "../../maze/options";
import { boundaryPredicate } from "../../maze/portals";
import { makeProjection } from "../../maze/projection";
import { selectWays } from "../../maze/select-ways";
import { simplify } from "../../maze/simplify";
import { placeTreats } from "../../maze/treats";
import type { OsmNode } from "../../maze/types";
import { GASLAMP_PRESET } from "./support/gaslamp";

function corridor(a: number, b: number, pts: [number, number][], dir: 1 | -1 | 0): GCorridor {
  const vertices = pts.map(([x, y], i) => ({ x, y, osm: 1000 * a + i }));
  return { a, b, vertices, lengthMm: polylineLengthMm(vertices), dir };
}

function graphOf(corridors: GCorridor[]): Graph {
  const junctions = new Map<number, { id: number; x: number; y: number }>();
  for (const c of corridors) {
    const f = c.vertices[0]!;
    const l = c.vertices[c.vertices.length - 1]!;
    junctions.set(c.a, { id: c.a, x: f.x, y: f.y });
    junctions.set(c.b, { id: c.b, x: l.x, y: l.y });
  }
  return { junctions, corridors };
}

/** A runs west to east at y = 0; B runs east to west 11 m north, both one-way (opposed). */
const dual = (): Graph =>
  graphOf([corridor(1, 2, [[0, 0], [100, 0]], 1), corridor(3, 4, [[100, 11], [0, 11]], 1)]);

describe("collapseCarriageways", () => {
  it("turns a pair into one corridor with one set of end junctions and one treat row", () => {
    const before = dual();
    const out = collapseCarriageways(before);
    expect(out.corridors).toHaveLength(1);
    expect(out.junctions.size).toBe(2);
    expect([...out.junctions.keys()].sort()).toEqual([1, 2]);
    const c = out.corridors[0]!;
    expect(c.dir).toBe(0);
    expect([c.a, c.b]).toEqual([1, 2]);
    // Ends sit on the centroid of the joined junctions: (0, 5.5) and (100, 5.5).
    expect(c.vertices[0]).toEqual({ x: 0, y: 5.5, osm: 1 });
    expect(c.vertices[c.vertices.length - 1]).toEqual({ x: 100, y: 5.5, osm: 2 });
    expect(c.lengthMm).toBe(polylineLengthMm(c.vertices));
    const rows = (g: Graph): number =>
      new Set(placeTreats(assignCorridorIds(g.corridors), 12).map((t) => t.corridorId)).size;
    expect(rows(before)).toBe(2);
    expect(rows(out)).toBe(1);
  });

  it("is pure: the input graph is not changed and a copy is returned", () => {
    const g = dual();
    const snapshot = JSON.stringify([[...g.junctions], g.corridors]);
    const out = collapseCarriageways(g);
    expect(JSON.stringify([[...g.junctions], g.corridors])).toBe(snapshot);
    expect(out).not.toBe(g);
    const none = graphOf([corridor(1, 2, [[0, 0], [50, 0]], 0)]);
    const copy = collapseCarriageways(none);
    expect(copy).toEqual(none);
    expect(copy.corridors[0]).not.toBe(none.corridors[0]);
  });

  it("is idempotent and deterministic", () => {
    const once = collapseCarriageways(dual());
    expect(collapseCarriageways(once)).toEqual(once);
    expect(collapseCarriageways(dual())).toEqual(once);
  });

  it("gives the same result when the corridor array order is reversed", () => {
    const g = dual();
    const rev: Graph = { junctions: g.junctions, corridors: [...g.corridors].reverse() };
    const norm = (x: Graph): string => JSON.stringify(assignCorridorIds(x.corridors));
    expect(norm(collapseCarriageways(rev))).toBe(norm(collapseCarriageways(g)));
  });

  it("keeps a bent pair's bend and gives interior vertices the lower-key corridor's osm", () => {
    const a = corridor(1, 2, [[0, 0], [50, 0], [50, 60]], 1);
    const b = corridor(3, 4, [[61, 60], [61, 11], [0, 11]], 1);
    const out = collapseCarriageways(graphOf([a, b]));
    expect(out.corridors).toHaveLength(1);
    const vs = out.corridors[0]!.vertices;
    expect(vs.length).toBeGreaterThan(2);
    const aOsm = new Set(a.vertices.map((v) => v.osm));
    for (const v of vs.slice(1, -1)) expect(aOsm.has(v.osm!)).toBe(true);
  });
});

describe("centreline geometry", () => {
  it("drops points within 0.5 m of a line and keeps a real bend", () => {
    const flat = douglasPeucker([[0, 0], [10, 0.3], [20, 0]], 0.5);
    expect(flat).toEqual([[0, 0], [20, 0]]);
    expect(douglasPeucker([[0, 0], [10, 5], [20, 0]], 0.5)).toHaveLength(3);
  });

  it("averages two parallel lines to the line between them", () => {
    const a = [{ x: 0, y: 0 }, { x: 40, y: 0 }];
    const b = [{ x: 0, y: 10 }, { x: 40, y: 10 }];
    expect(buildCentreline(a, b)).toEqual([{ x: 0, y: 5 }, { x: 40, y: 5 }]);
  });
});

describe("collapseCarriageways on Gaslamp", () => {
  const preset = GASLAMP_PRESET;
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
  const graph = simplify(
    annotateDirections(buildGraph(segments, pos), selection.kept),
    resolveOptions(),
    boundaryPredicate(preset.bbox),
  );
  const out = collapseCarriageways(graph);

  it("turns the two pairs into two corridors", () => {
    expect(detectCarriagewayPairs(graph)).toHaveLength(2);
    // 4 corridors become 2 centrelines; the short connector between the two joined junctions of
    // the second pair becomes a zero-length self-loop and is dropped by applyClusters.
    expect(out.corridors).toHaveLength(graph.corridors.length - 3);
    expect(out.corridors.every((c) => c.a !== c.b || c.lengthMm > 0)).toBe(true);
    expect(out.corridors.filter((c) => c.dir === 0 && c.vertices.length >= 2)).not.toHaveLength(0);
    expect(out.junctions.size).toBeLessThan(graph.junctions.size);
    expect(detectCarriagewayPairs(out)).toHaveLength(0);
    console.log(
      `Gaslamp collapse: corridors ${graph.corridors.length} -> ${out.corridors.length}, junctions ${graph.junctions.size} -> ${out.junctions.size}`,
    );
  });

  it("is idempotent and deterministic", () => {
    expect(collapseCarriageways(out)).toEqual(out);
    expect(collapseCarriageways(graph)).toEqual(out);
  });
});
