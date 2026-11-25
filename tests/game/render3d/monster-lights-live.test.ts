// characters-feel-world task 4.1 (S.1): live-path check of the brighter monster lights.
// Builds the real scene, runs updateScene, and reads the merged groundDiscs mesh and each rig's glow material.
// **Validates: Requirement 8 (Tracking_Spotlight), monster eye glow**
import { afterAll, describe, expect, it } from "vitest";
import { Color } from "three";
import { DEFAULT_CONFIG } from "../../../game/config";
import { MONSTER_EYE_GAIN } from "../../../game/render3d/actor-meshes";
import { POOL_ALPHA_SCALE, poolIntensity } from "../../../game/render3d/lamp-pools";
import { disposeScene, buildScene, updateScene } from "../../../game/render3d/scene";
import { MONSTER_POOL_GAIN } from "../../../game/render3d/spotlight-model";
import { createRound, type GameState } from "../../../game/sim/state";
import { buildMazeIndex } from "../../../planner/maze-index";
import { buildSyntheticMaze } from "../../support/synthetic-maze";
import { syntheticCity } from "../../support/synthetic-city";

const maze = buildSyntheticMaze({ cols: 4, rows: 4, spacing: 60, seed: 3 });
const handle = buildScene(maze, syntheticCity(maze));
const base = createRound({ maze, index: buildMazeIndex(maze), config: DEFAULT_CONFIG }, 0);
// Every monster out of the den, so no pool is dimmed by DEN_DIM.
const state: GameState = { ...base, monsters: base.monsters.map((m) => ({ ...m, denWait: 0, released: true })) };
const TICK = 0;
updateScene(handle, state, state, 0, true, TICK); // Reduce_Motion: the disc pulse is exactly 1

afterAll(() => disposeScene(handle));

describe("monster lights on the live path (buildScene + updateScene)", () => {
  const { discs } = handle;
  const poolY = (slot: number): number => discs.pool.getY(discs.base + discs.capacity + slot);

  it("monster pool instances carry the gain; Woody's pool has none", () => {
    expect(discs.mesh.name).toBe("groundDiscs");
    expect(handle.monsters).toHaveLength(4);
    expect(poolY(0)).toBeCloseTo(1, 6);
    for (let k = 1; k <= 4; k++) expect(poolY(k)).toBeCloseTo(1 * MONSTER_POOL_GAIN, 6);
  });

  it("lamp-pool instances (index < base) are unchanged by the gain", () => {
    expect(discs.lamps).toBe(handle.data.lamps.length);
    expect(discs.base).toBe(discs.lamps + handle.data.portalEnds.length);
    expect(discs.lamps).toBeGreaterThan(0);
    for (let i = 0; i < discs.lamps; i++) {
      expect(discs.pool.getX(i)).toBe(0);
      expect(discs.pool.getY(i)).toBeCloseTo(poolIntensity(TICK, i, handle.seed, true) * POOL_ALPHA_SCALE, 6);
    }
  });

  it("monster glow materials are scaled by MONSTER_EYE_GAIN; Woody's has no gain", () => {
    expect(MONSTER_EYE_GAIN).toBeGreaterThan(1);
    const white = new Color(1, 1, 1);
    expect(handle.woody.glowMaterial.color.equals(white)).toBe(true);
    for (const rig of handle.monsters) {
      expect(rig.glowMaterial.color.r).toBeCloseTo(MONSTER_EYE_GAIN, 6);
      expect(rig.glowMaterial.color.g).toBeCloseTo(MONSTER_EYE_GAIN, 6);
      expect(rig.glowMaterial.color.b).toBeCloseTo(MONSTER_EYE_GAIN, 6);
    }
  });
});
