// characters-feel-world task 14.1 (Requirements 37.1 to 37.3): live-path check of what the frame-check hook feeds the report.
// There is no GL in the default suite, so this runs the real parts the hook uses on a built scene: the live own-disc masks
// of the scene's ground discs, `phaseInfo` of a real state, `ringReports` with five entries, and `withEffectOff` on the real
// tension and death-look fields (the effect is off inside the render callback and restored after, also when it throws).
// **Validates: Requirements 37.1, 37.2, 37.3**
import { afterAll, describe, expect, it } from "vitest";
import { PerspectiveCamera } from "three";
import { DEFAULT_CONFIG } from "../../../../game/config";
import { effectIsOff, withEffectOff } from "../../../../game/render3d/frame-check/effect-off";
import { luminanceFrame, measureFrame } from "../../../../game/render3d/frame-check/metrics";
import { liveOwnDiscMasks } from "../../../../game/render3d/frame-check/own-disc-live";
import { phaseInfo } from "../../../../game/render3d/frame-check/phase";
import { ringReports } from "../../../../game/render3d/frame-check/ring-report";
import { buildScene, disposeScene, updateScene } from "../../../../game/render3d/scene";
import { VIGNETTE_MAX_ALPHA } from "../../../../game/render3d/vignette";
import { createRound } from "../../../../game/sim/state";
import { buildMazeIndex } from "../../../../planner/maze-index";
import { buildSyntheticMaze } from "../../../support/synthetic-maze";
import { syntheticCity } from "../../../support/synthetic-city";

const maze = buildSyntheticMaze({ cols: 5, rows: 5, spacing: 60, seed: 3 });
const handle = buildScene(maze, syntheticCity(maze));
const state = createRound({ maze, index: buildMazeIndex(maze), config: DEFAULT_CONFIG }, 0);
afterAll(() => disposeScene(handle));

describe("ring report, live path", () => {
  it("reports the phase and five rings for a built scene", () => {
    updateScene(handle, state, state, 0, false, 0);
    const camera = new PerspectiveCamera(40, 1, 1, 5000);
    camera.position.set(0, 600, 300);
    camera.lookAt(0, 0, 0);
    const w = 64, h = 48;
    const masks = liveOwnDiscMasks(handle.discs, camera, w, h);
    const rgba = new Uint8Array(w * h * 4).fill(30);
    const ids = new Uint8Array(w * h);
    const fc5 = measureFrame(rgba, ids, new Uint8Array(w * h * 4), w, h, undefined, masks).fc5;
    const rings = ringReports({ ids, lum: luminanceFrame(rgba, w * h), width: w, height: h, actors: fc5.actors, masks });
    expect(rings).toHaveLength(5);
    expect(rings.map((r) => r.actor)).toEqual(["actorWoody", "actorWolfy", "actorDrac", "actorMummie", "actorFranky"]);
    expect(rings.every((r) => Array.isArray(r.otherActorsInRing))).toBe(true);
    expect(phaseInfo(state)).toMatchObject({ phase: state.screen, tick: state.tick });
  });

  it("withEffectOff switches the tension and the death look off for the render and restores them", () => {
    handle.tension.tint = 0.6;
    handle.fx.grey = 0.7;
    handle.fx.vignetteAlpha = 0.9;
    expect(effectIsOff(handle, "tension")).toBe(false);
    expect(effectIsOff(handle, "deathLook")).toBe(false);
    withEffectOff(handle, "tension", () => {
      expect(handle.tension.tint).toBe(0);
      expect(handle.fx.grey).toBe(0.7);
    });
    withEffectOff(handle, "deathLook", () => {
      expect(handle.fx.grey).toBe(0);
      expect(handle.fx.vignetteAlpha).toBe(VIGNETTE_MAX_ALPHA);
      expect(handle.tension.tint).toBe(0.6);
    });
    expect(() => withEffectOff(handle, "tension", () => { throw new Error("x"); })).toThrow("x");
    expect([handle.tension.tint, handle.fx.grey, handle.fx.vignetteAlpha]).toEqual([0.6, 0.7, 0.9]);
    handle.tension.tint = 0;
    handle.fx.grey = 0;
    handle.fx.vignetteAlpha = VIGNETTE_MAX_ALPHA;
    expect(effectIsOff(handle, "tension") && effectIsOff(handle, "deathLook")).toBe(true);
  });
});
