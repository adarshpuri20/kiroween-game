// characters-feel-world task 5.2 (W.1): Property 8, the surroundings triangle budget for any slab size.
// **Validates: Requirements 11.1, 11.2**
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { buildSurroundings } from "../../../../game/render3d/city/surroundings";
import { propConfig } from "../../../support/prop-config";

const PROP = "Feature: characters-feel-world, Property 8: surroundings triangle budget for any slab size";
const tris = (g: { index: { count: number } | null } | null): number => (g?.index ? g.index.count / 3 : 0);

const boxArb = fc
  .record({
    w: fc.double({ min: 100, max: 600, noNaN: true }),
    d: fc.double({ min: 100, max: 600, noNaN: true }),
    cx: fc.double({ min: -1000, max: 1000, noNaN: true }),
    cz: fc.double({ min: -1000, max: 1000, noNaN: true }),
  })
  .map(({ w, d, cx, cz }) => ({ minX: cx - w / 2, maxX: cx + w / 2, minZ: cz - d / 2, maxZ: cz + d / 2 }));
const seedArb = fc.integer({ min: 0, max: 2 ** 32 - 1 });

describe("Property 8: surroundings triangle budget", () => {
  it("High <= 8,000 and Medium <= 3,000 triangles, Low is null, same inputs give the same positions", () => {
    fc.assert(
      fc.property(boxArb, seedArb, (box, seed) => {
        const high = buildSurroundings(box, seed, "high");
        const medium = buildSurroundings(box, seed, "medium");
        expect(buildSurroundings(box, seed, "low")).toBeNull();
        expect(tris(high)).toBeLessThanOrEqual(8000);
        expect(tris(medium)).toBeLessThanOrEqual(3000);
        const again = buildSurroundings(box, seed, "high")!;
        expect(Array.from(again.getAttribute("position").array)).toEqual(Array.from(high!.getAttribute("position").array));
      }),
      { ...propConfig(PROP), numRuns: 100 },
    );
  });
});
