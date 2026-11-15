// Task 7.1: per-tier pass-cost model and the Frame_Budget (80 draw calls, 250,000 triangles, every pass counted).
// **Validates: Requirements 13.1, 13.4, 13.5, 13.10, 7.5, 21.9**
// **Property 20: The bake adds no mesh and no draw call** (the per-tier draw-call and budget part)
import { describe, expect, it, vi } from "vitest";
import { applyWolfyForm } from "../../../../game/render3d/actor-meshes";
import { BONE_TRIANGLES_MAX } from "../../../../game/render3d/pickup-geometry";
import type { QualityTier } from "../../../../game/render3d/quality/tier-selector";
import { buildScene } from "../../../../game/render3d/scene";
import { gaslampAvailable, gaslampMaze, gaslampName } from "../../../support/gaslamp";
import { syntheticCity } from "../../../support/synthetic-city";
import { budgetFailure, describeCost, FRAME_BUDGET, passCost, type TierCost } from "./pass-cost";

const skipBake = vi.hoisted(() => ({ on: false }));
vi.mock("../../../../game/render3d/baked/bake-apply", async (importOriginal) => {
  const real = await importOriginal<typeof import("../../../../game/render3d/baked/bake-apply")>();
  return {
    ...real,
    bakeEnvironment: (...args: Parameters<typeof real.bakeEnvironment>) =>
      skipBake.on ? { ...args[1], extraTriangles: 0 } : real.bakeEnvironment(...args),
  };
});

const TIERS: readonly QualityTier[] = ["high", "medium", "low"];

/** Gaslamp with Woody, four Monsters (one form each, as drawn), all pickups and the Actor_Discs. */
function drawnScene() {
  // The real buildings file is not committed yet: synthetic blocks go through the production pipeline.
  const h = buildScene(gaslampMaze!, syntheticCity(gaslampMaze!));
  for (const rig of h.monsters) applyWolfyForm(rig, "active", "normal");
  return h;
}

function allTiers(h: ReturnType<typeof drawnScene>): TierCost[] {
  return TIERS.map((t) => passCost(h, t));
}

describe("pass-cost model (Gaslamp)", () => {
  it.each(["medium", "low"] as const)(gaslampName("%s stays inside the Frame_Budget; totals are in the failure message"), (tier) => {
    if (!gaslampAvailable) return;
    const c = passCost(drawnScene(), tier);
    console.log(`PASS-COST ${describeCost(c)}`);
    expect(budgetFailure([c]), budgetFailure([c])).toBe("");
  });

  it(gaslampName("high stays inside the Frame_Budget (80 calls, 250,000 triangles)"), () => {
    if (!gaslampAvailable) return;
    expect(FRAME_BUDGET).toEqual({ drawCalls: 80, triangles: 250_000 });
    const c = passCost(drawnScene(), "high");
    console.log(`PASS-COST ${describeCost(c)}`);
    expect(c.drawCalls, describeCost(c)).toBeLessThanOrEqual(FRAME_BUDGET.drawCalls);
    expect(c.triangles, describeCost(c)).toBeLessThanOrEqual(FRAME_BUDGET.triangles);
  });

  it(gaslampName("the budget check fails for a deliberately oversized scene and lists every tier"), () => {
    if (!gaslampAvailable) return;
    const h = drawnScene();
    // Bones are 48 triangles now (task 12.1), so more clones are needed to go over the cap than with 288.
    for (let i = 0; i < 60; i++) h.scene.add(h.props.treats.mesh.clone());
    const costs = allTiers(h);
    const message = budgetFailure(costs);
    expect(message).not.toBe("");
    for (const t of TIERS) expect(message).toContain(`${t}: `);
    expect(message).toContain("triangles");
  });

  it("the budget check fails on either limit alone", () => {
    const ok: TierCost = { tier: "high", passes: [], drawCalls: 80, triangles: 250_000 };
    expect(budgetFailure([ok])).toBe("");
    expect(budgetFailure([{ ...ok, drawCalls: 81 }])).not.toBe("");
    expect(budgetFailure([{ ...ok, triangles: 250_001 }])).not.toBe("");
  });

  it(gaslampName("the model counts the passes each tier runs"), () => {
    if (!gaslampAvailable) return;
    const [high, medium, low] = allTiers(drawnScene());
    expect(high!.passes.map((p) => p.name)).toEqual([
      "main", "shadow", "gtao normal render", "gtao full-screen", "bloom emitter render", "unreal bloom + blend",
      "grade + vignette",
    ]);
    expect(medium!.passes.map((p) => p.name)).toEqual([
      "main", "shadow", "bloom emitter render", "unreal bloom + blend", "grade + vignette",
    ]);
    expect(low!.passes.map((p) => p.name)).toEqual(["main", "vignette"]);
  });

  it(gaslampName("roofsLow is left out of the AO pass but is in the bloom pass"), () => {
    if (!gaslampAvailable) return;
    const h = drawnScene();
    const roofs = h.scene.getObjectByName("roofsLow")!;
    const cost = passCost(h, "high");
    const ao = cost.passes.find((p) => p.name === "gtao normal render")!;
    roofs.visible = false;
    const aoWithout = passCost(h, "high").passes.find((p) => p.name === "gtao normal render")!;
    const bloomWithout = passCost(h, "high").passes.find((p) => p.name === "bloom emitter render")!;
    const bloom = cost.passes.find((p) => p.name === "bloom emitter render")!;
    roofs.visible = true;
    expect(aoWithout).toEqual(ao);
    expect(bloomWithout.drawCalls).toBe(bloom.drawCalls - 1);
  });

  it(gaslampName("a bone has at most 300 triangles"), () => {
    if (!gaslampAvailable) return;
    const h = drawnScene();
    const mesh = h.props.treats.mesh;
    const perBone = mesh.geometry.getIndex()!.count / 3;
    expect(perBone).toBeLessThanOrEqual(BONE_TRIANGLES_MAX);
    expect(BONE_TRIANGLES_MAX).toBeLessThanOrEqual(300);
  });

  it(gaslampName("the draw-call total with and without bake-apply is the same in every tier"), () => {
    if (!gaslampAvailable) return;
    skipBake.on = false;
    const withBake = allTiers(drawnScene()).map((c) => c.drawCalls);
    skipBake.on = true;
    let without: number[];
    try {
      without = allTiers(drawnScene()).map((c) => c.drawCalls);
    } finally {
      skipBake.on = false;
    }
    expect(without).toEqual(withBake);
  });

  it(gaslampName("Medium and Low margins are at least as wide as the High margin"), () => {
    if (!gaslampAvailable) return;
    const [high, medium, low] = allTiers(drawnScene()) as [TierCost, TierCost, TierCost];
    const margin = (c: TierCost) => ({
      calls: FRAME_BUDGET.drawCalls - c.drawCalls,
      triangles: FRAME_BUDGET.triangles - c.triangles,
    });
    for (const c of [medium, low]) {
      expect(margin(c).calls, describeCost(c)).toBeGreaterThanOrEqual(margin(high).calls);
      expect(margin(c).triangles, describeCost(c)).toBeGreaterThanOrEqual(margin(high).triangles);
    }
  });
});
