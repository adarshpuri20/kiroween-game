// visual-city-shape task 2.2: budget model calibration, frozen caps, lever ladder.
// **Validates: Requirements 14.1, 14.2, 14.3, 14.4, 15.1**
import { describe, expect, it } from "vitest";
import {
  chooseLevers,
  type Counts,
  type Detail,
  FRAME_BUDGET,
  leverLadder,
  modelCost,
} from "../../../../game/render3d/city/budget-model";

const ESTIMATE: Counts = { footprints: 220, segments: 1650, roofCapTris: 1210, streetSegments: 260, junctions: 38, trees: 360 };
const FULL: Detail = { facade: 0, treeScale: 1, footprintKeep: 1 };

// Exact sums of the per-pass rows measured by triangle-split.test.ts (task 2.1).
const MEASURED = {
  high: { actors: 15_864 + 8_076 + 1_216, other: 146_392 + 10_836 + 19_948, calls: 72, total: 239_981 },
  medium: { actors: 15_864 + 1_216, other: 146_608 + 19_948, calls: 57, total: 206_634 },
  low: { actors: 15_864, other: 146_608, calls: 33, total: 178_699 },
} as const;

describe("budget model", () => {
  it("freezes the caps at 80 calls and 250,000 triangles", () => {
    expect(FRAME_BUDGET).toEqual({ calls: 80, triangles: 250_000 });
    expect(Object.isFrozen(FRAME_BUDGET)).toBe(true);
  });

  it.each(["high", "medium", "low"] as const)("%s: other and actors match the measured rows within 1%%", (tier) => {
    const c = modelCost(tier, ESTIMATE, FULL);
    for (const cat of ["actors", "other"] as const) {
      expect(Math.abs(c.byCategory[cat] - MEASURED[tier][cat]) / MEASURED[tier][cat]).toBeLessThan(0.01);
    }
  });

  it("totals are the category sum plus the fixed full-screen cost", () => {
    const c = modelCost("high", ESTIMATE, FULL);
    expect(c.triangles).toBe(c.fixed + Object.values(c.byCategory).reduce((a, b) => a + b, 0));
    expect(c.fixed).toBe(21);
  });

  it("with no city the totals reproduce the measured base plus the new fixed meshes", () => {
    const empty: Counts = { footprints: 0, segments: 0, roofCapTris: 0, streetSegments: 0, junctions: 0, trees: 0 };
    const c = modelCost("low", empty, FULL);
    expect(c.byCategory.actors + c.byCategory.other + c.fixed).toBe(MEASURED.low.actors + MEASURED.low.other + 2);
  });

  it("draw calls are the same for any content size", () => {
    const big: Counts = { footprints: 9000, segments: 70_000, roofCapTris: 50_000, streetSegments: 4000, junctions: 900, trees: 9000 };
    for (const t of ["high", "medium", "low"] as const) {
      expect(modelCost(t, big, FULL).calls).toBe(modelCost(t, ESTIMATE, FULL).calls);
    }
  });

  it("draw calls land at about 74, 59 and 34 as the design expects", () => {
    expect(modelCost("high", ESTIMATE, FULL).calls).toBe(MEASURED.high.calls + 2);
    expect(modelCost("medium", ESTIMATE, FULL).calls).toBe(MEASURED.medium.calls + 2);
    expect(modelCost("low", ESTIMATE, FULL).calls).toBe(MEASURED.low.calls + 1);
  });

  it("the ladder walks facade, then trees, then footprints, and never gets dearer", () => {
    const ladder = leverLadder();
    expect(ladder.slice(0, 3).map((d) => d.facade)).toEqual([0, 1, 2]);
    expect(ladder.slice(3, 6).map((d) => d.treeScale)).toEqual([0.5, 0.25, 0]);
    expect(ladder.slice(6).map((d) => d.footprintKeep)).toEqual([0.9, 0.8, 0.7, 0.6, 0.5]);
    const costs = ladder.map((d) => modelCost("high", ESTIMATE, d).triangles);
    for (let i = 1; i < costs.length; i++) expect(costs[i]!).toBeLessThanOrEqual(costs[i - 1]!);
  });

  it("chooseLevers returns the first setting that fits", () => {
    const r = chooseLevers(ESTIMATE);
    if (r.ok) expect(modelCost("high", ESTIMATE, r.detail).triangles).toBeLessThanOrEqual(FRAME_BUDGET.triangles);
    const tiny = chooseLevers({ ...ESTIMATE, segments: 10, roofCapTris: 10, trees: 0 });
    expect(tiny).toEqual({ ok: true, detail: FULL });
  });

  it("with counts far above the estimate chooseLevers fails and the caps stay unchanged", () => {
    const huge: Counts = { footprints: 5000, segments: 40_000, roofCapTris: 30_000, streetSegments: 1650, junctions: 200, trees: 5000 };
    const r = chooseLevers(huge);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.cost.triangles).toBeGreaterThan(FRAME_BUDGET.triangles);
    expect(FRAME_BUDGET).toEqual({ calls: 80, triangles: 250_000 });
  });
});
