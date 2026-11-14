import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { selectWays } from "../../maze/select-ways";
import type { OsmWay } from "../../maze/types";
import { GASLAMP_PRESET } from "./support/gaslamp";
import { wayIsKept } from "./support/maze-checks";
import { PROP_CONFIG } from "./support/prop-config";
import { syntheticExtractArb } from "./support/synthetic-extract";
import { tagsArb } from "./support/synthetic-tags";

// Feature: maze-core, Property 11: Way selection matches the keep rule
// **Validates: Requirements 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.8**

/** Checks every part of Property 11 for one input list. */
function checkSelection(ways: OsmWay[]): void {
  const before = structuredClone(ways);
  const beforeOrder = [...ways];
  const { kept, waysKept, waysExcluded } = selectWays(ways);

  // Kept set equals the oracle's set (IDs are unique in every input used here).
  const expectedIds = ways.filter((w) => wayIsKept(w)).map((w) => w.id);
  expect(new Set(kept.map((w) => w.id))).toEqual(new Set(expectedIds));
  expect(kept.length).toBe(expectedIds.length);
  for (const w of kept) expect(wayIsKept(w)).toBe(true);

  // Sorted by way ID.
  for (let i = 1; i < kept.length; i++) expect(kept[i - 1]!.id).toBeLessThan(kept[i]!.id);

  // Counts add up.
  expect(waysKept).toBe(kept.length);
  expect(waysKept + waysExcluded).toBe(ways.length);

  // Input not mutated: same content and same order.
  expect(ways).toEqual(before);
  expect(ways.every((w, i) => w === beforeOrder[i])).toBe(true);
}

const waysArb: fc.Arbitrary<OsmWay[]> = fc
  .uniqueArray(fc.integer({ min: 1, max: 1_000_000 }), { minLength: 0, maxLength: 60 })
  .chain((ids) =>
    fc
      .array(tagsArb, { minLength: ids.length, maxLength: ids.length })
      .map((tags) => ids.map((id, i): OsmWay => ({ id, nodes: [id * 2, id * 2 + 1], tags: tags[i]! }))),
  );

describe("Property 11: Way selection matches the keep rule", () => {
  it("matches the oracle on ways with generated tags", () => {
    fc.assert(
      fc.property(waysArb, (ways) => {
        checkSelection(ways);
      }),
      PROP_CONFIG,
    );
  });

  it("matches the oracle on the ways of synthetic extracts", () => {
    fc.assert(
      fc.property(syntheticExtractArb, (extract) => {
        checkSelection(extract.ways);
      }),
      PROP_CONFIG,
    );
  });

  it("matches the oracle on the real Gaslamp preset ways", () => {
    checkSelection(GASLAMP_PRESET.extract.ways);
  });
});
