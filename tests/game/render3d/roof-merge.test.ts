// Roofs and roof detail are one MAIN draw (Forest 2026-11-24 15:00, task 2.8 follow-up). The coarse roofs keep their
// shadow through a shadow-only twin, so the shadow pass is unchanged. Live path: buildScene and setCityTier.
import { afterAll, describe, expect, it } from "vitest";
import type { Mesh } from "three";
import { SHADOW_CAMERA_MASK, SHADOW_ONLY } from "../../../game/render3d/actor-silhouettes";
import { MAIN } from "../../../game/render3d/pipeline/layers";
import { buildSurroundings } from "../../../game/render3d/city/surroundings";
import { buildScene, disposeScene, setCityTier } from "../../../game/render3d/scene";
import { countNamed, countShadow } from "../../../game/render3d/scene-stats";
import type { QualityTier } from "../../../game/render3d/quality/tier-selector";
import { buildSyntheticMaze } from "../../support/synthetic-maze";
import { syntheticCity } from "../../support/synthetic-city";

const TIERS: QualityTier[] = ["high", "medium", "low", "high"];

describe("merged roof mesh", () => {
  const maze = buildSyntheticMaze({ cols: 4, rows: 4, spacing: 60, seed: 5 });
  const h = buildScene(maze, syntheticCity(maze));
  afterAll(() => disposeScene(h));

  it("the scene has one roofs mesh and no separate roofDetail mesh", () => {
    expect(countNamed(h.scene, "roofs")).toBe(1);
    expect(countNamed(h.scene, "roofDetail")).toBe(0);
    expect(h.scene.getObjectByName("roofDetail")).toBeUndefined();
  });

  it.each(TIERS)("tier %s: roofs holds coarse + detail, the shadow twin holds the coarse roofs only", (tier) => {
    setCityTier(h, tier);
    const city = h.data.city!;
    const roofs = h.scene.getObjectByName("roofs") as Mesh;
    const twin = h.scene.getObjectByName("roofShadow") as Mesh;
    expect(roofs).toBe(h.roofs);
    expect(twin).toBe(h.roofShadow);
    expect(city.roofDetail.indices.length).toBeGreaterThan(0);
    // Task 5.1: the surroundings ride in the same mesh after coarse + detail (none at Low).
    const around = buildSurroundings(h.slabBox, h.seed, tier);
    expect(roofs.geometry.index!.count).toBe(
      city.roofs.indices.length + city.roofDetail.indices.length + (around?.index?.count ?? 0),
    );
    expect(roofs.geometry.getAttribute("position").count).toBe(
      city.roofs.positions.length / 3 + city.roofDetail.positions.length / 3 + (around?.getAttribute("position").count ?? 0),
    );
    expect(twin.geometry.index!.count).toBe(city.roofs.indices.length);
    // Look is unchanged: the merged mesh is drawn in the main pass and receives shadows; it does not cast.
    expect(roofs.layers.mask).toBe(MAIN);
    expect([roofs.castShadow, roofs.receiveShadow]).toEqual([false, true]);
    // Shadows are unchanged: the coarse roofs are the only roof caster, drawn once, never in the main pass.
    expect(twin.layers.mask).toBe(SHADOW_ONLY);
    expect([twin.castShadow, twin.receiveShadow]).toEqual([true, false]);
    let casters = 0;
    h.scene.traverse((o) => { if ((o.name === "roofs" || o.name === "roofShadow") && o.castShadow) casters++; });
    expect(casters).toBe(1);
    expect(countShadow(h.scene, SHADOW_CAMERA_MASK).drawCalls).toBeGreaterThan(0);
  });
});
