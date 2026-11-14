import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { generateMaze, generateMazeDetailed } from "../../maze";
import type { GeneratorOptions, Preset } from "../../maze";
import { GASLAMP_PRESET } from "./support/gaslamp";
import { PROP_CONFIG } from "./support/prop-config";
import { syntheticPresetArb } from "./support/synthetic-extract";

const seedArb = fc.integer({ min: 0, max: 4294967295 });

const optionsArb: fc.Arbitrary<Partial<GeneratorOptions>> = fc.record(
  {
    deadEndThreshold: fc.integer({ min: 0, max: 100 }),
    mergeDistance: fc.integer({ min: 0, max: 20 }),
    treatSpacing: fc.integer({ min: 1, max: 40 }),
    minJunctions: fc.integer({ min: 0, max: 40 }),
    powerUpCount: fc.integer({ min: 0, max: 8 }),
  },
  { requiredKeys: [] },
);

function isResult(r: unknown): boolean {
  const x = r as { ok?: unknown; value?: unknown; error?: { kind?: unknown } };
  if (x.ok === true) return x.value !== undefined;
  return x.ok === false && (x.error?.kind === "maze-too-small" || x.error?.kind === "invalid-seed");
}

function clone<T>(v: T): T {
  return structuredClone(v);
}

describe("Feature: maze-core, Property 8: Generation never throws", () => {
  // Validates: Requirements 4.4, 10.6, 10.9, 11.8, 13.7
  it("synthetic extracts with defects always give a Result and leave the input unchanged", () => {
    fc.assert(
      fc.property(syntheticPresetArb, seedArb, optionsArb, (preset, seed, options) => {
        const before = clone(preset);
        const a = generateMaze(preset, seed, options);
        const b = generateMazeDetailed(preset, seed, options);
        expect(isResult(a)).toBe(true);
        expect(isResult(b.result)).toBe(true);
        expect(preset).toEqual(before);
      }),
      PROP_CONFIG,
    );
  });

  it("the real Gaslamp preset gives a Result for several seeds and option sets", () => {
    const optionSets: Partial<GeneratorOptions>[] = [
      {},
      { deadEndThreshold: 0, mergeDistance: 0, treatSpacing: 1, minJunctions: 0, powerUpCount: 0 },
      { deadEndThreshold: 100, mergeDistance: 20, treatSpacing: 40, minJunctions: 40, powerUpCount: 8 },
      { minJunctions: 100000 },
    ];
    const gaslamp: Preset = GASLAMP_PRESET;
    for (const seed of [0, 1, 42, 123456, 4294967295]) {
      for (const options of optionSets) {
        expect(isResult(generateMaze(gaslamp, seed, options))).toBe(true);
        expect(isResult(generateMazeDetailed(gaslamp, seed, options).result)).toBe(true);
      }
    }
  });
});

describe("Feature: maze-core, Property 10: Seed validation (generateMaze side)", () => {
  // Validates: Requirements 11.8
  const notSeedArb = fc.oneof(
    fc.integer({ min: -1_000_000, max: -1 }),
    fc.integer({ min: 4294967296, max: 9_007_199_254_740_991 }),
    fc.double({ noInteger: true, noNaN: true, noDefaultInfinity: true }).filter((n) => !Number.isInteger(n)),
    fc.constantFrom(Number.NaN, Infinity, -Infinity, -0.5, 1.5, 4294967295.5, null, undefined),
    fc.string(),
    fc.integer({ min: 0, max: 1000 }).map(String),
    fc.boolean(),
    fc.constantFrom(5n, [], [1], {}, { seed: 1 }),
  );

  it("any non-seed value gives Invalid_Seed_Error and no Maze", () => {
    fc.assert(
      fc.property(notSeedArb, (seed) => {
        for (const r of [generateMaze(GASLAMP_PRESET, seed), generateMazeDetailed(GASLAMP_PRESET, seed).result]) {
          expect(r.ok).toBe(false);
          if (!r.ok) expect(r.error.kind).toBe("invalid-seed");
          expect("value" in r).toBe(false);
        }
      }),
      PROP_CONFIG,
    );
  });
});
