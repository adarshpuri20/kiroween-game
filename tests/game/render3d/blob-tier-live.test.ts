// characters-feel-world task 12.3 (Requirements 35.6 to 35.9): the Medium actor contact blob is tighter.
// Live path: buildScene, setBlobTier (what gl-renderer.ts calls on a tier change), updateScene, then the contactBlobs
// instance matrices. High and Low keep the pre-12.3 scale 1.3 (High draws no blobs at all); pumpkin blobs never change.
// **Validates: Requirements 35.6, 35.7, 35.8**
import { afterAll, describe, expect, it } from "vitest";
import { Matrix4 } from "three";
import { DEFAULT_CONFIG } from "../../../game/config";
import { BLOB_ACTOR_SCALE_BY_TIER, blobsVisible, createContactBlobs, setBlobTier } from "../../../game/render3d/contact-blobs";
import { monsterFootprint } from "../../../game/render3d/monster-rigs";
import { WOODY_FOOTPRINT_M } from "../../../game/render3d/characters/woody";
import { buildScene, disposeScene, updateScene } from "../../../game/render3d/scene";
import type { QualityTier } from "../../../game/render3d/quality/tier-selector";
import { createRound, type GameState } from "../../../game/sim/state";
import { buildMazeIndex } from "../../../planner/maze-index";
import { buildSyntheticMaze } from "../../support/synthetic-maze";
import { syntheticCity } from "../../support/synthetic-city";

const maze = buildSyntheticMaze({ cols: 4, rows: 4, spacing: 60, seed: 3 });
const handle = buildScene(maze, syntheticCity(maze));
const base = createRound({ maze, index: buildMazeIndex(maze), config: DEFAULT_CONFIG }, 0);
const state: GameState = { ...base, monsters: base.monsters.map((m) => ({ ...m, denWait: 0, released: true })) };
afterAll(() => disposeScene(handle));

const m = new Matrix4();
/** Diameter (metres) of blob instance `i` as drawn. */
const diameterOf = (i: number): number => {
  handle.blobs.mesh.getMatrixAt(i, m);
  return 2 * Math.hypot(m.elements[0]!, m.elements[1]!, m.elements[2]!);
};
const drawnAt = (tier: QualityTier): number[] => {
  setBlobTier(handle.blobs, tier);
  updateScene(handle, state, state, 0, true, 0);
  return Array.from({ length: handle.blobs.mesh.count }, (_, i) => diameterOf(i));
};

describe("contact blob scale per tier on the live path (task 12.3)", () => {
  // Task 13.4: Medium 0.78 (12.3) -> 1.3 (own-disc mask of 13.1 makes the tighter blob unnecessary; scan passes at 1.3).
  it("pins the per-tier values: High 1.3, Medium 1.3 (was 0.78 from 12.3 to 13.3), Low 1.3", () => {
    expect(BLOB_ACTOR_SCALE_BY_TIER).toEqual({ high: 1.3, medium: 1.3, low: 1.3 });
    expect([blobsVisible("high"), blobsVisible("medium"), blobsVisible("low")]).toEqual([false, true, true]);
  });

  it("setBlobTier writes the tier's scale and visibility; createContactBlobs starts at its tier's scale", () => {
    for (const tier of ["high", "medium", "low"] as const) {
      setBlobTier(handle.blobs, tier);
      expect(handle.blobs.actorScale).toBe(BLOB_ACTOR_SCALE_BY_TIER[tier]);
      expect(handle.blobs.mesh.visible).toBe(tier !== "high");
      const fresh = createContactBlobs(tier);
      expect(fresh.actorScale).toBe(BLOB_ACTOR_SCALE_BY_TIER[tier]);
      fresh.mesh.geometry.dispose();
    }
  });

  it("Medium actor blobs equal the Low ones (1.3, was 0.6 x Low); High and Low are identical; pumpkin blobs never change", () => {
    const low = drawnAt("low"), high = drawnAt("high"), medium = drawnAt("medium");
    expect(high).toEqual(low);
    const woody = WOODY_FOOTPRINT_M * handle.woody.inner.scale.x;
    expect(low[0]).toBeCloseTo(woody * 1.3, 6);
    expect(medium[0]).toBeCloseTo(woody * 1.3, 6);
    for (let k = 1; k <= 4; k++) {
      const rig = handle.monsters[k - 1]!;
      expect(rig.root.visible).toBe(true);
      expect(low[k]).toBeCloseTo(monsterFootprint(k - 1, "active") * rig.inner.scale.z * 1.3, 6);
      expect(medium[k]! / low[k]!).toBeCloseTo(1, 6);
    }
    for (let i = 5; i < low.length; i++) expect(medium[i]).toBe(low[i]);
  });
});
