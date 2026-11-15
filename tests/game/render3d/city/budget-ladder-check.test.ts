// visual-city-shape task 2.4: stop-and-report check on the estimated lever ladder.
// Runs chooseLevers on the design's assumed counts and on the real Gaslamp street counts.
// Output lines start `LADDER-CHECK` (run: npx vitest run tests/game/render3d/city/budget-ladder-check.test.ts).
// **Validates: Requirements 14.2, 14.3**
import { describe, expect, it } from "vitest";
import { chooseLevers, type Counts, FRAME_BUDGET, modelCost } from "../../../../game/render3d/city/budget-model";
import { gaslampAvailable, gaslampMaze, gaslampName } from "../../../support/gaslamp";

const ESTIMATE: Counts = {
  footprints: 220, segments: 1650, roofCapTris: 1210, streetSegments: 260, junctions: 38, trees: 360,
  roofAllowance: { high: 60_000, medium: 36_000, low: 12_000 }, shadowCasters: 6_000,
};

function report(label: string, counts: Counts): ReturnType<typeof chooseLevers> {
  const r = chooseLevers(counts);
  const detail = r.ok ? r.detail : r.best;
  for (const tier of ["high", "medium", "low"] as const) {
    const c = modelCost(tier, counts, detail);
    const cats = Object.entries(c.byCategory)
      .map(([k, v]) => `${k}=${v}`)
      .join(" ");
    console.log(
      `LADDER-CHECK ${label} ok=${r.ok} detail=${JSON.stringify(detail)} ${tier}: tris=${c.triangles} (margin ${FRAME_BUDGET.triangles - c.triangles}) calls=${c.calls} (margin ${FRAME_BUDGET.calls - c.calls}) fixed=${c.fixed} ${cats}`,
    );
  }
  return r;
}

describe("lever ladder on the estimated counts", () => {
  it("the design estimate fits the caps without raising them", () => {
    const r = report("estimate", ESTIMATE);
    expect(r.ok).toBe(true);
    expect(FRAME_BUDGET).toEqual({ calls: 80, triangles: 250_000 });
  });

  it(gaslampName("the real Gaslamp street counts with the estimated buildings and trees fit"), () => {
    if (!gaslampAvailable || !gaslampMaze) return;
    const streetSegments = gaslampMaze.corridors.reduce((n, c) => n + c.polyline.length - 1, 0);
    const counts: Counts = { ...ESTIMATE, streetSegments, junctions: gaslampMaze.junctions.length };
    console.log(`LADDER-CHECK real street counts: streetSegments=${streetSegments} junctions=${counts.junctions}`);
    const r = report("real-streets", counts);
    expect(r.ok).toBe(true);
  });
});
