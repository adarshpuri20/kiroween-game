import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { generateMaze } from "../../maze";
import type { Preset } from "../../maze";
import { GASLAMP_PRESET } from "./support/gaslamp";
import { PROP_CONFIG } from "./support/prop-config";
import { syntheticPresetArb } from "./support/synthetic-extract";

const seedArb = fc.integer({ min: 0, max: 4294967295 });

function checkSeeds(preset: Preset, s1: number, s2: number): void {
  const a = generateMaze(preset, s1);
  const b = generateMaze(preset, s2);
  expect(a.ok).toBe(b.ok);
  if (a.ok && b.ok) {
    expect(a.value.seed).toBe(s1);
    expect(b.value.seed).toBe(s2);
    expect(a.value.neighbourhoodId).toBe(b.value.neighbourhoodId);
    expect({ ...a.value, seed: 0 }).toEqual({ ...b.value, seed: 0 });
  } else if (!a.ok && !b.ok) {
    expect(a.error).toEqual(b.error);
  }
}

// Feature: maze-core, Property 6: The Seed changes only the seed field
// Validates: Requirements 11.1, 11.2, 11.6, 12.11, 13.5
describe("Feature: maze-core, Property 6: The Seed changes only the seed field", () => {
  it("synthetic extracts: two seeds differ only in the seed field", () => {
    fc.assert(
      fc.property(syntheticPresetArb, seedArb, seedArb, (preset, s1, s2) => {
        checkSeeds(preset, s1, s2);
      }),
      PROP_CONFIG,
    );
  });

  it("real Gaslamp preset: two seeds differ only in the seed field", () => {
    fc.assert(
      fc.property(seedArb, seedArb, (s1, s2) => {
        checkSeeds(GASLAMP_PRESET, s1, s2);
      }),
      { numRuns: 20 },
    );
  });
});
