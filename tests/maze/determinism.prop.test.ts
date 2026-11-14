import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { generateMaze, serializeMaze } from "../../maze/index";
import type { Preset } from "../../maze/index";
import { GASLAMP_PRESET } from "./support/gaslamp";
import { syntheticPresetArb } from "./support/synthetic-extract";
import { PROP_CONFIG } from "./support/prop-config";

// Seeds: mostly valid integers, plus some invalid values so error results are compared too.
const seedArb: fc.Arbitrary<unknown> = fc.oneof(
  { weight: 8, arbitrary: fc.integer({ min: 0, max: 2 ** 32 - 1 }) },
  { weight: 1, arbitrary: fc.constantFrom<unknown>(-1, 1.5, NaN, "7", null, undefined) },
);

function outcome(preset: Preset, seed: unknown): unknown {
  const r = generateMaze(preset, seed);
  return r.ok ? { ok: true, text: serializeMaze(r.value) } : { ok: false, error: r.error };
}

function check(preset: Preset, seed: unknown): void {
  const before = JSON.stringify(preset);
  const first = outcome(preset, seed);
  expect(JSON.stringify(preset)).toBe(before); // input not mutated
  const second = outcome(preset, seed);
  const cloned = outcome(structuredClone(preset), seed);
  expect(second).toEqual(first);
  expect(cloned).toEqual(first);
  if ((first as { ok: boolean }).ok) {
    expect((second as { text: string }).text === (first as { text: string }).text).toBe(true);
    expect((cloned as { text: string }).text === (first as { text: string }).text).toBe(true);
  }
  expect(JSON.stringify(preset)).toBe(before);
}

// Feature: maze-core, Property 5: Same input and same Seed give byte-identical output
describe("Feature: maze-core, Property 5: Same input and same Seed give byte-identical output", () => {
  // Validates: Requirements 11.3, 11.5, 13.4
  it("synthetic presets: repeated and cloned runs match byte for byte", () => {
    fc.assert(
      fc.property(syntheticPresetArb, seedArb, (preset, seed) => {
        check(preset, seed);
      }),
      PROP_CONFIG,
    );
  });

  // Validates: Requirements 11.3, 11.5, 13.4
  it("real Gaslamp preset: repeated and cloned runs match byte for byte", () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 2 ** 32 - 1 }), (seed) => {
        check(GASLAMP_PRESET, seed);
      }),
      { ...PROP_CONFIG, numRuns: 5 },
    );
  });
});
