import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { generateMaze } from "../../maze";
import type { GeneratorOptions, OsmExtract, Preset } from "../../maze";
import { GASLAMP_PRESET } from "./support/gaslamp";
import { PROP_CONFIG } from "./support/prop-config";
import { SYNTHETIC_BBOX, syntheticPresetArb } from "./support/synthetic-extract";

// Feature: maze-core, Property 9: Too-small graphs give Maze_Too_Small_Error
// Validates: Requirements 3.9, 6.14, 9.6, 10.5, 10.7, 10.8, 13.8

const seedArb = fc.integer({ min: 0, max: 4294967295 });

/** Learns the simplified Junction count J: from the Maze if one comes out, else from the error. */
function junctionCountOf(preset: Preset, seed: number): number {
  const r = generateMaze(preset, seed, { minJunctions: 0, powerUpCount: 0 });
  if (r.ok) return r.value.junctions.length;
  if (r.error.kind !== "maze-too-small") throw new Error(`unexpected error ${r.error.kind}`);
  return r.error.junctionCount;
}

function checkThresholds(preset: Preset, seed: number, powerUpCount: number): void {
  const j = junctionCountOf(preset, seed);

  const above: Partial<GeneratorOptions> = { minJunctions: j + 1, powerUpCount };
  const tooMany = generateMaze(preset, seed, above);
  expect(tooMany.ok).toBe(false);
  if (!tooMany.ok) {
    expect(tooMany.error).toMatchObject({ kind: "maze-too-small", junctionCount: j, minJunctions: j + 1, powerUpCount });
  }

  const exact = generateMaze(preset, seed, { minJunctions: j, powerUpCount });
  if (j >= powerUpCount + 2) {
    expect(exact.ok).toBe(true);
    if (exact.ok) expect(exact.value.junctions.length).toBe(j);
  } else {
    expect(exact.ok).toBe(false);
    if (!exact.ok) expect(exact.error).toMatchObject({ kind: "maze-too-small", junctionCount: j, powerUpCount });
  }

  // powerUpCount large enough that J < powerUpCount + 2, with minJunctions satisfied.
  const bigPowerUps = generateMaze(preset, seed, { minJunctions: 0, powerUpCount: j + 1 });
  expect(bigPowerUps.ok).toBe(false);
  if (!bigPowerUps.ok) {
    expect(bigPowerUps.error).toMatchObject({ kind: "maze-too-small", junctionCount: j, powerUpCount: j + 1 });
  }
}

describe("Property 9: too-small graphs give Maze_Too_Small_Error", () => {
  it("synthetic extracts: minJunctions J+1 errors with junctionCount J; exactly J gives a Maze", () => {
    fc.assert(
      fc.property(syntheticPresetArb, seedArb, fc.integer({ min: 0, max: 6 }), (preset, seed, powerUps) => {
        checkThresholds(preset, seed, powerUps);
      }),
      PROP_CONFIG,
    );
  });

  it("extracts with no kept ways give junctionCount 0", () => {
    const rejectedTags = fc.constantFrom<Record<string, string>[]>(
      { highway: "footway" },
      { highway: "motorway" },
      { highway: "residential", access: "private" },
      { building: "yes" },
      {},
    );
    const noKeptArb = fc.array(rejectedTags, { maxLength: 8 }).map((tagList): Preset => {
      const nodes = tagList.flatMap((_, i) => [
        { id: 2 * i + 1, lat: SYNTHETIC_BBOX.south + 0.001 + i * 0.0001, lon: SYNTHETIC_BBOX.west + 0.001 },
        { id: 2 * i + 2, lat: SYNTHETIC_BBOX.south + 0.001 + i * 0.0001, lon: SYNTHETIC_BBOX.west + 0.002 },
      ]);
      const extract: OsmExtract = {
        nodes,
        ways: tagList.map((tags, i) => ({ id: 100 + i, nodes: [2 * i + 1, 2 * i + 2], tags: { ...tags } })),
      };
      return { shortName: "synthetic", bbox: SYNTHETIC_BBOX, extract };
    });
    fc.assert(
      fc.property(noKeptArb, seedArb, fc.integer({ min: 0, max: 6 }), (preset, seed, powerUpCount) => {
        const r = generateMaze(preset, seed, { minJunctions: 1, powerUpCount });
        expect(r.ok).toBe(false);
        if (!r.ok) expect(r.error).toMatchObject({ kind: "maze-too-small", junctionCount: 0 });
      }),
      PROP_CONFIG,
    );
  });

  // Junction count 38 became 41 on purpose in task 8.1 (boundary stubs kept), then 38 again in 1.2.0 (task 3.10):
  // the settle stage merges close junctions and collapses carriageways. Old pins: 41 and minJunctions 42.
  it("real Gaslamp preset: 38 Junctions; minJunctions 39 errors, 38 gives a Maze", () => {
    fc.assert(
      fc.property(seedArb, (seed) => {
        const tooMany = generateMaze(GASLAMP_PRESET, seed, { minJunctions: 39 });
        expect(tooMany.ok).toBe(false);
        if (!tooMany.ok) expect(tooMany.error).toMatchObject({ kind: "maze-too-small", junctionCount: 38, minJunctions: 39 });

        const exact = generateMaze(GASLAMP_PRESET, seed, { minJunctions: 38 });
        expect(exact.ok).toBe(true);
        if (exact.ok) expect(exact.value.junctions.length).toBe(38);
      }),
      { ...PROP_CONFIG, numRuns: 25 },
    );
  });

  // Portals first (Forest, 2026-11-18): portal ends are not power-up candidates. Old limit: 37 (41 junctions - Puppy_Start
  // - Den - 2 portal ends). New limit: 30 (38 junctions - Puppy_Start - Den - 6 portal ends of the 3 links).
  it("real Gaslamp preset: powerUpCount 31 or more gives an error with junctionCount 38; 30 gives a Maze", () => {
    fc.assert(
      fc.property(seedArb, fc.integer({ min: 31, max: 100 }), (seed, powerUpCount) => {
        const r = generateMaze(GASLAMP_PRESET, seed, { minJunctions: 20, powerUpCount });
        expect(r.ok).toBe(false);
        if (!r.ok) expect(r.error).toMatchObject({ kind: "maze-too-small", junctionCount: 38, powerUpCount });
      }),
      { ...PROP_CONFIG, numRuns: 25 },
    );
    const edge = generateMaze(GASLAMP_PRESET, 1, { minJunctions: 20, powerUpCount: 30 });
    expect(edge.ok).toBe(true);
  });
});
