import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { clipWays } from "../../maze/clip";
import { buildGraph } from "../../maze/graph-build";
import type { Graph, Pt } from "../../maze/graph-types";
import { DEFAULT_OPTIONS, resolveOptions } from "../../maze/options";
import { makeProjection } from "../../maze/projection";
import { selectWays } from "../../maze/select-ways";
import { simplify } from "../../maze/simplify";
import type { Bbox, GeneratorOptions, OsmExtract } from "../../maze/types";
import { GASLAMP_PRESET } from "./support/gaslamp";
import { PROP_CONFIG } from "./support/prop-config";
import { SYNTHETIC_BBOX, syntheticExtractArb } from "./support/synthetic-extract";

function rawGraph(extract: OsmExtract, bbox: Bbox): Graph {
  const { kept } = selectWays(extract.ways);
  const segments = clipWays(kept, extract.nodes, bbox);
  const proj = makeProjection(bbox);
  const byId = new Map(extract.nodes.map((n) => [n.id, n] as const));
  const pos = new Map<number, Pt>();
  for (const s of segments) {
    for (const id of s.nodeIds) {
      const n = byId.get(id);
      if (n && n.lat !== undefined && n.lon !== undefined && !pos.has(id)) pos.set(id, proj.project(n.lat, n.lon));
    }
  }
  return buildGraph(segments, pos);
}

type V = { x: number; y: number; osm?: number };
const vKey = (v: V) => `${v.x},${v.y},${v.osm ?? ""}`;

/** Canonical, order-independent description of a graph. */
function canonical(g: Graph): { junctions: string[]; corridors: string[] } {
  const junctions = [...g.junctions.values()].map((j) => `${j.id}@${j.x},${j.y}`).sort();
  const corridors = g.corridors
    .map((c) => {
      let a = c.a;
      let b = c.b;
      let vs = c.vertices.map(vKey);
      const rev = [...vs].reverse();
      if (a > b || (a === b && rev.join("|") < vs.join("|"))) {
        [a, b] = [b, a];
        vs = rev;
      }
      return `${a}-${b}:${c.lengthMm}:${vs.join("|")}`;
    })
    .sort();
  return { junctions, corridors };
}

const optionsArb: fc.Arbitrary<GeneratorOptions> = fc
  .record({
    deadEndThreshold: fc.integer({ min: 0, max: 80 }),
    mergeDistance: fc.integer({ min: 0, max: 20 }),
  })
  .map((o) => resolveOptions(o));

describe("Feature: maze-core, Property 4: Simplification is idempotent", () => {
  it("simplify(simplify(g)) equals simplify(g) on synthetic extracts (default options)", () => {
    // **Validates: Requirements 6.3, 6.4, 6.7**
    fc.assert(
      fc.property(syntheticExtractArb, (extract) => {
        const once = simplify(rawGraph(extract, SYNTHETIC_BBOX), DEFAULT_OPTIONS);
        const twice = simplify(once, DEFAULT_OPTIONS);
        expect(canonical(twice)).toEqual(canonical(once));
      }),
      PROP_CONFIG,
    );
  });

  it("is idempotent for varied deadEndThreshold and mergeDistance", () => {
    // **Validates: Requirements 6.3, 6.4, 6.7**
    fc.assert(
      fc.property(syntheticExtractArb, optionsArb, (extract, opts) => {
        const once = simplify(rawGraph(extract, SYNTHETIC_BBOX), opts);
        const twice = simplify(once, opts);
        expect(canonical(twice)).toEqual(canonical(once));
      }),
      PROP_CONFIG,
    );
  });

  it("is idempotent on the real Gaslamp preset", () => {
    // **Validates: Requirements 6.3, 6.4, 6.7**
    const g = rawGraph(GASLAMP_PRESET.extract, GASLAMP_PRESET.bbox);
    const once = simplify(g, DEFAULT_OPTIONS);
    expect(once.junctions.size).toBeGreaterThan(0);
    expect(canonical(simplify(once, DEFAULT_OPTIONS))).toEqual(canonical(once));
  });
});
