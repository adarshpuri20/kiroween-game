import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { clipWays } from "../../maze/clip";
import type { WaySegment } from "../../maze/clip";
import { buildGraph } from "../../maze/graph-build";
import { makeProjection, round3, toMm } from "../../maze/projection";
import { selectWays } from "../../maze/select-ways";
import type { Bbox, OsmExtract } from "../../maze/types";
import { GASLAMP_PRESET } from "./support/gaslamp";
import { PROP_CONFIG } from "./support/prop-config";
import { SYNTHETIC_BBOX, syntheticExtractArb } from "./support/synthetic-extract";

type Pt = { x: number; y: number };

function prepare(extract: OsmExtract, bbox: Bbox): { segments: WaySegment[]; pos: Map<number, Pt> } {
  const proj = makeProjection(bbox);
  const pos = new Map<number, Pt>();
  for (const n of extract.nodes) {
    if (pos.has(n.id)) continue;
    if (typeof n.lat !== "number" || typeof n.lon !== "number") continue;
    if (!Number.isFinite(n.lat) || !Number.isFinite(n.lon)) continue;
    pos.set(n.id, proj.project(n.lat, n.lon));
  }
  const { kept } = selectWays(extract.ways);
  return { segments: clipWays(kept, extract.nodes, bbox), pos };
}

/** Independent oracle: checks buildGraph's output against degrees computed from the segments. */
function checkAgainstOracle(segments: WaySegment[], pos: Map<number, Pt>): void {
  const graph = buildGraph(segments, pos);

  // Raw edges and degrees, straight from the clipped segments.
  const degree = new Map<number, number>();
  let edgeCount = 0;
  const pairs: [number, number][] = [];
  for (const s of segments) {
    for (let k = 1; k < s.nodeIds.length; k++) {
      const u = s.nodeIds[k - 1]!;
      const v = s.nodeIds[k]!;
      if (u === v || !pos.has(u) || !pos.has(v)) continue;
      degree.set(u, (degree.get(u) ?? 0) + 1);
      degree.set(v, (degree.get(v) ?? 0) + 1);
      pairs.push([u, v]);
      edgeCount++;
    }
  }

  // Expected junctions: degree != 2, plus the smallest ID of each component made only of degree-2 nodes.
  const expected = new Set<number>();
  for (const [id, d] of degree) if (d !== 2) expected.add(id);
  const parent = new Map<number, number>();
  const find = (a: number): number => {
    let r = a;
    while (parent.get(r) !== r) r = parent.get(r)!;
    parent.set(a, r);
    return r;
  };
  for (const id of degree.keys()) parent.set(id, id);
  for (const [u, v] of pairs) parent.set(find(u), find(v));
  const compMin = new Map<number, number>();
  const compHasJunction = new Set<number>();
  for (const id of degree.keys()) {
    const r = find(id);
    compMin.set(r, Math.min(compMin.get(r) ?? id, id));
    if (expected.has(id)) compHasJunction.add(r);
  }
  for (const [r, min] of compMin) if (!compHasJunction.has(r)) expected.add(min);

  // Junction set.
  expect([...graph.junctions.keys()].sort((a, b) => a - b)).toEqual([...expected].sort((a, b) => a - b));
  for (const [id, j] of graph.junctions) {
    expect(j.id).toBe(id);
    expect({ x: j.x, y: j.y }).toEqual(pos.get(id));
  }

  // Corridor count: every chain ends at two junction ends, so count = sum of junction degrees / 2.
  let junctionDegreeSum = 0;
  for (const id of expected) junctionDegreeSum += degree.get(id)!;
  expect(graph.corridors.length).toBe(junctionDegreeSum / 2);

  // Corridor shape, ends, length, edge total, interior coverage.
  const interior = new Map<number, number>();
  let corridorEdges = 0;
  for (const c of graph.corridors) {
    expect(graph.junctions.has(c.a)).toBe(true);
    expect(graph.junctions.has(c.b)).toBe(true);
    expect(c.vertices.length).toBeGreaterThanOrEqual(2);
    expect(c.vertices[0]!.osm).toBe(c.a);
    expect(c.vertices[c.vertices.length - 1]!.osm).toBe(c.b);
    let sum = 0;
    for (let i = 0; i < c.vertices.length; i++) {
      const v = c.vertices[i]!;
      expect({ x: v.x, y: v.y }).toEqual(pos.get(v.osm!));
      if (i > 0) {
        const p = c.vertices[i - 1]!;
        sum += Math.hypot(v.x - p.x, v.y - p.y);
      }
      if (i > 0 && i < c.vertices.length - 1) interior.set(v.osm!, (interior.get(v.osm!) ?? 0) + 1);
    }
    expect(Number.isInteger(c.lengthMm)).toBe(true);
    expect(c.lengthMm).toBe(toMm(round3(sum)));
    corridorEdges += c.vertices.length - 1;
  }
  expect(corridorEdges).toBe(edgeCount);

  // Every degree-2 non-junction node is an interior vertex exactly once; nothing else is interior.
  const degree2 = [...degree].filter(([id, d]) => d === 2 && !expected.has(id)).map(([id]) => id);
  expect([...interior.keys()].sort((a, b) => a - b)).toEqual(degree2.sort((a, b) => a - b));
  for (const count of interior.values()) expect(count).toBe(1);
}

describe("Property 15: Junction and Corridor construction matches the graph oracle", () => {
  it("Feature: maze-core, Property 15: holds on synthetic extracts", () => {
    // **Validates: Requirements 5.1, 5.2, 5.5, 5.6, 5.9**
    fc.assert(
      fc.property(syntheticExtractArb, (extract) => {
        const { segments, pos } = prepare(extract, SYNTHETIC_BBOX);
        checkAgainstOracle(segments, pos);
      }),
      { ...PROP_CONFIG, numRuns: Math.max(100, PROP_CONFIG.numRuns ?? 100) },
    );
  });

  it("Feature: maze-core, Property 15: holds on the real Gaslamp preset", () => {
    // **Validates: Requirements 5.1, 5.2, 5.5, 5.6, 5.9**
    const { segments, pos } = prepare(GASLAMP_PRESET.extract, GASLAMP_PRESET.bbox);
    expect(segments.length).toBeGreaterThan(0);
    checkAgainstOracle(segments, pos);
  });
});
