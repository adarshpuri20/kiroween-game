// Carriageway pair detection (spec maze-dual-carriageway-and-wraps, task 3.3). Detection only.

import { describe, expect, it } from "vitest";
import { detectCarriagewayPairs } from "../../maze/carriageway";
import { assignCorridorIds } from "../../maze/corridor-ids";
import { clipWays } from "../../maze/clip";
import { buildGraph } from "../../maze/graph-build";
import { type GCorridor, type Graph, type Pt, polylineLengthMm } from "../../maze/graph-types";
import { annotateDirections } from "../../maze/oneway";
import { resolveOptions } from "../../maze/options";
import { boundaryPredicate } from "../../maze/portals";
import { makeProjection } from "../../maze/projection";
import { selectWays } from "../../maze/select-ways";
import { simplify } from "../../maze/simplify";
import type { OsmNode } from "../../maze/types";
import { GASLAMP_PRESET } from "./support/gaslamp";

function corridor(
  a: number,
  b: number,
  pts: [number, number][],
  dir: 1 | -1 | 0,
): GCorridor {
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

/** West to east at y = 0, `len` metres long. */
const east = (len: number, gap: number, dir: 1 | -1 | 0 = 1): GCorridor =>
  corridor(1, 2, [[0, gap ? 0 : 0], [len, 0]], dir);
/** East to west at y = gap (joined to different junction ids, as a real pair would be). */
const west = (len: number, gap: number, dir: 1 | -1 | 0 = 1, x0 = len): GCorridor =>
  corridor(3, 4, [[x0, gap], [x0 - len, gap]], dir);

describe("detectCarriagewayPairs", () => {
  it("accepts opposite one-way corridors 11 m apart with full overlap", () => {
    // B is stored east to west with dir 1 (travel along its own vertex order): opposed to A.
    const pairs = detectCarriagewayPairs(graphOf([east(100, 0), west(100, 11)]));
    expect(pairs).toEqual([{ a: 0, b: 1, reversed: true, meanGapCm: 1100 }]);
  });

  it("accepts the same pair when B is stored in A's direction with dir -1", () => {
    const b = corridor(3, 4, [[0, 11], [100, 11]], -1);
    const pairs = detectCarriagewayPairs(graphOf([east(100, 0), b]));
    expect(pairs).toHaveLength(1);
    expect(pairs[0]!.reversed).toBe(false);
  });

  it("rejects a two-way side", () => {
    expect(detectCarriagewayPairs(graphOf([east(100, 0), west(100, 11, 0)]))).toEqual([]);
    expect(detectCarriagewayPairs(graphOf([east(100, 0, 0), west(100, 11)]))).toEqual([]);
  });

  it("rejects two corridors that travel the same way", () => {
    const b = corridor(3, 4, [[0, 11], [100, 11]], 1);
    expect(detectCarriagewayPairs(graphOf([east(100, 0), b]))).toEqual([]);
  });

  it("rejects corridors 30 m apart", () => {
    expect(detectCarriagewayPairs(graphOf([east(100, 0), west(100, 30)]))).toEqual([]);
  });

  it("rejects partial overlap (B leaves the street for over half of its length)", () => {
    // Ends match within 22 m, but most of B's samples lie more than 22 m from A.
    const b = corridor(3, 4, [[100, 11], [65, 11], [50, 60], [35, 11], [0, 11]], 1);
    expect(detectCarriagewayPairs(graphOf([east(100, 0), b]))).toEqual([]);
  });

  it("does not pair a corridor with itself", () => {
    expect(detectCarriagewayPairs(graphOf([east(100, 0)]))).toEqual([]);
  });

  it("takes one pair per corridor, nearest first, independent of array order", () => {
    const a = east(100, 0);
    const near = west(100, 8);
    const far = corridor(5, 6, [[100, 16], [0, 16]], 1);
    const fwd = detectCarriagewayPairs(graphOf([a, near, far]));
    expect(fwd).toHaveLength(1);
    const rev = detectCarriagewayPairs(graphOf([far, near, a]));
    expect(rev).toHaveLength(1);
    expect(fwd[0]!.meanGapCm).toBe(rev[0]!.meanGapCm);
    // The pair found is a/near (gap 8 m), not a/far (gap 16 m) or near/far.
    expect(fwd[0]!.meanGapCm).toBe(800);
  });
});

describe("detectCarriagewayPairs on Gaslamp", () => {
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

  it("finds exactly the two pairs recorded in task 1", () => {
    const idOf = (c: GCorridor): string => assignCorridorIds([c])[0]!.id;
    const found = detectCarriagewayPairs(graph)
      .map((p) => [idOf(graph.corridors[p.a]!), idOf(graph.corridors[p.b]!)].sort())
      .sort((x, y) => (x[0]! < y[0]! ? -1 : 1));
    expect(found).toEqual(
      [
        ["49080850-1041765553-5837177069", "49080850-49112938-5837177078"],
        ["1041765553-10040862974-10281361616", "49112938-10040862975-10281361617"],
      ].map((p) => [...p].sort()).sort((x, y) => (x[0]! < y[0]! ? -1 : 1)),
    );
  });

  it("is deterministic", () => {
    expect(detectCarriagewayPairs(graph)).toEqual(detectCarriagewayPairs(graph));
  });
});
