import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { buildMazeIndex } from "../../planner/maze-index";
import { pathLength } from "../../planner/path-length";
import { planRoute } from "../../planner/plan-route";
import { floydWarshall, referenceShortestMm } from "../support/oracles";
import { propConfig } from "../support/prop-config";
import { positionPairArb, syntheticMazeArb } from "../support/synthetic-maze";

// Feature: game-loop, Property 17: Planner plans are shortest
// **Validates: Requirements 10.7, 10.9, 10.11, 18.10, 18.13**
describe("Property 17: Planner plans are shortest", () => {
  it("Plan length equals the Floyd-Warshall reference and pathLength agrees", () => {
    const arb = syntheticMazeArb.chain((maze) =>
      positionPairArb(maze).map(([a, b]) => ({ maze, a, b })),
    );
    fc.assert(
      fc.property(arb, ({ maze, a, b }) => {
        const index = buildMazeIndex(maze);
        const fw = floydWarshall(maze);
        const plan = planRoute(index, a, b);
        expect(plan.ok).toBe(true);
        if (!plan.ok) return;
        const expectedMm = referenceShortestMm(maze, a, b, fw);
        expect(Number.isFinite(expectedMm)).toBe(true);
        // Plan.length is in metres rounded to millimetres.
        expect(Math.round(plan.value.length * 1000)).toBe(expectedMm);

        // The steps add up to the same length (within rounding of partial steps).
        const sum = plan.value.steps.reduce((s, t) => s + Math.abs(t.toDistance - t.fromDistance), 0);
        expect(Math.abs(sum - plan.value.length)).toBeLessThanOrEqual(0.002 * (plan.value.steps.length + 1));

        // pathLength gives the same value as the Plan length.
        const pl = pathLength(index, a, b);
        expect(pl.ok).toBe(true);
        if (pl.ok) expect(pl.value).toBe(plan.value.length);
      }),
      propConfig("Property 17: Planner plans are shortest"),
    );
  });
});
