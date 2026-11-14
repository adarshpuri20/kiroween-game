import { describe, expect, it } from "vitest";
import * as fc from "fast-check";
import { createPipeline } from "../../../../game/render3d/pipeline/pipeline";
import { bufferRatio } from "../../../../game/render3d/quality/pass-list";
import { makeOptions } from "./pipeline-stubs";

// Feature: visual-pipeline-characters, Property 9: Every pass is resized to the same buffer size
describe("Property 9: every pass is resized to the same buffer size", () => {
  it("**Validates: Requirements 1.5, 2.1, 2.5**", () => {
    const dpr = fc.oneof(
      fc.double({ min: -4, max: 6, noNaN: true }),
      fc.constantFrom(NaN, 0, -1, 1, 1.5, 2, 3, Infinity, -Infinity),
    );
    fc.assert(
      fc.property(
        fc.constantFrom("high", "medium" as const),
        fc.integer({ min: 1, max: 4000 }),
        fc.integer({ min: 1, max: 4000 }),
        dpr,
        (tier, w, h, ratioIn) => {
          const { options } = makeOptions(tier as "high" | "medium");
          const p = createPipeline(options);
          p.resize(w, h, ratioIn);
          const r = bufferRatio(ratioIn);
          expect(r).toBe(Number.isFinite(ratioIn) && ratioIn > 0 ? Math.min(ratioIn, 2) : 1);
          for (const pass of p.passes) {
            const last = (pass as unknown as { sizes: Array<[number, number]> }).sizes.at(-1)!;
            expect(last[0]).toBeCloseTo(w * r, 6);
            expect(last[1]).toBeCloseTo(h * r, 6);
          }
          p.dispose();
        },
      ),
      { numRuns: 150 },
    );
  });
});
