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

const ROOFS = { high: 60_000, medium: 36_000, low: 12_000 } as const;
const ESTIMATE: Counts = {
  footprints: 220, segments: 1650, roofCapTris: 1210, streetSegments: 260, junctions: 38, trees: 360,
  roofAllowance: ROOFS, shadowCasters: 6_000,
};
const FULL: Detail = { facade: 0, treeScale: 1, footprintKeep: 1 };

// Exact sums of the per-pass rows measured by triangle-split.test.ts, re-measured after the P1 bone (task 12.1).
const MEASURED = {
  high: { actors: 15_864 + 8_076 + 1_216, other: 32_392 + 10_836 + 8_548, calls: 72 },
  medium: { actors: 15_864 + 1_216, other: 32_608 + 8_548, calls: 57 },
  low: { actors: 15_864, other: 32_608, calls: 33 },
} as const;
// Extra calls from Spec C: shadow pass (4 at High and Medium), roofDetail 1, silhouettes 1, plus the old fixed meshes.
const SHADOW_CALLS = { high: 4, medium: 4, low: 0 } as const;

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
    expect(c.fixed).toBe(19); // 4 GTAO + 14 bloom + 1 grade pass; the vignette is folded in (task 11.1)
  });

  it("with no city the totals reproduce the measured base plus the new fixed meshes", () => {
    const empty: Counts = {
      footprints: 0, segments: 0, roofCapTris: 0, streetSegments: 0, junctions: 0, trees: 0,
      roofAllowance: { high: 0, medium: 0, low: 0 }, shadowCasters: 0,
    };
    const c = modelCost("low", empty, FULL);
    expect(c.byCategory.actors + c.byCategory.other + c.fixed).toBe(MEASURED.low.actors + MEASURED.low.other + 2);
  });

  it("draw calls are the same for any content size", () => {
    const big: Counts = {
      footprints: 9000, segments: 70_000, roofCapTris: 50_000, streetSegments: 4000, junctions: 900, trees: 9000,
      roofAllowance: ROOFS, shadowCasters: 6_000,
    };
    for (const t of ["high", "medium", "low"] as const) {
      expect(modelCost(t, big, FULL).calls).toBe(modelCost(t, ESTIMATE, FULL).calls);
    }
  });

  it("draw calls: the old base plus roofDetail, silhouettes and the shadow pass", () => {
    // Old base: measured + 1 at High and Medium (the grade pass; the vignette is folded in, task 11.1) or + 1 (Low,
    // the vignette quad); new: +2 main-pass meshes, + shadow calls.
    expect(modelCost("high", ESTIMATE, FULL).calls).toBe(MEASURED.high.calls + 1 + 2 + SHADOW_CALLS.high);
    expect(modelCost("medium", ESTIMATE, FULL).calls).toBe(MEASURED.medium.calls + 1 + 2 + SHADOW_CALLS.medium);
    expect(modelCost("low", ESTIMATE, FULL).calls).toBe(MEASURED.low.calls + 1 + 2);
  });

  it("the shadow pass is its own row: none at Low, four calls at High and Medium, and the levers shrink it", () => {
    expect(modelCost("low", ESTIMATE, FULL).byCategory.shadow).toBe(0);
    const high = modelCost("high", ESTIMATE, FULL);
    const walls = 10 * ESTIMATE.segments;
    const roofs = ESTIMATE.roofCapTris + 2 * ESTIMATE.segments + 0.4 * ROOFS.high;
    expect(high.byCategory.shadow).toBe(walls + roofs + 26 * ESTIMATE.trees + 6_000);
    const noTrees = modelCost("high", ESTIMATE, { ...FULL, shadowTrees: false });
    expect(high.byCategory.shadow - noTrees.byCategory.shadow).toBe(26 * ESTIMATE.trees);
    expect(noTrees.calls).toBe(high.calls - 1);
    const thin = modelCost("high", ESTIMATE, { ...FULL, roofCoarseShare: 0.25 });
    expect(high.byCategory.shadow - thin.byCategory.shadow).toBe(0.15 * ROOFS.high);
    const noActors = modelCost("high", ESTIMATE, { ...FULL, actorShadow: false });
    expect(high.byCategory.shadow - noActors.byCategory.shadow).toBe(6_000);
  });

  it("silhouette and spotlight rows are in the main pass at every tier", () => {
    for (const t of ["high", "medium", "low"] as const) {
      const c = modelCost(t, ESTIMATE, FULL);
      expect(c.byCategory.silhouette).toBe(6_000);
      expect(c.byCategory.spotlight).toBe(120);
    }
  });

  it("the caster levers come after facade and trees and before any footprint drop", () => {
    const ladder = leverLadder();
    const firstCaster = ladder.findIndex((d) => d.shadowTrees === false);
    const firstFootprint = ladder.findIndex((d) => d.footprintKeep < 1);
    expect(firstCaster).toBe(6);
    expect(firstFootprint).toBeGreaterThan(firstCaster + 2);
    expect(ladder[firstCaster + 1]!.roofCoarseShare).toBe(0.25);
    expect(ladder[firstCaster + 2]!.actorShadow).toBe(false);
  });

  it("the ladder walks facade, then trees, then footprints, and never gets dearer", () => {
    const ladder = leverLadder();
    expect(ladder.slice(0, 3).map((d) => d.facade)).toEqual([0, 1, 2]);
    expect(ladder.slice(3, 6).map((d) => d.treeScale)).toEqual([0.5, 0.25, 0]);
    expect(ladder.slice(9).map((d) => d.footprintKeep)).toEqual([0.9, 0.8, 0.7, 0.6, 0.5]);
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
    const huge: Counts = { footprints: 5000, segments: 40_000, roofCapTris: 30_000, streetSegments: 1650, junctions: 200, trees: 5000, roofAllowance: ROOFS, shadowCasters: 6_000 };
    const r = chooseLevers(huge);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.cost.triangles).toBeGreaterThan(FRAME_BUDGET.triangles);
    expect(FRAME_BUDGET).toEqual({ calls: 80, triangles: 250_000 });
  });
});
