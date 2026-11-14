// Task 7.2: updateScene reads state, never writes it, and places actors at the shared interpolated position.
// **Validates: Requirements 7.1, 7.3, 7.4, 13.4, 14.1** (Property 6, 3D half)
import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG } from "../../../game/config";
import { interpolatedXY } from "../../../game/render/interpolate";
import { Matrix4, Quaternion, Vector3 } from "three";
import { WOLFY_SCALE, WOODY_SCALE } from "../../../game/render3d/actor-meshes";
import { footprintDiameter, WOLFY_HEIGHT, WOODY_HEIGHT } from "../../../game/render3d/actors";
import { fitCamera, RENDER3D_MARGIN, TILT_DEG } from "../../../game/render3d/camera";
import {
  actorScaleFactor, discDiameter, WOLFY_DISC_COLOUR, WOODY_DISC_COLOUR,
} from "../../../game/render3d/readability";
import { applyView, buildScene, updateScene } from "../../../game/render3d/scene";
import { countScene } from "../../../game/render3d/scene-stats";
import { toLocal } from "../../../game/render3d/world";
import { createRound, type GameState } from "../../../game/sim/state";
import { buildMazeIndex } from "../../../planner/maze-index";
import { gaslampAvailable, gaslampMaze, gaslampName } from "../../support/gaslamp";

function deepFreeze<T>(o: T): T {
  if (o && typeof o === "object" && !Object.isFrozen(o)) {
    Object.freeze(o);
    Object.values(o as object).forEach(deepFreeze);
  }
  return o;
}

function states(): { prev: GameState; state: GameState } | null {
  if (!gaslampAvailable || !gaslampMaze) return null;
  const maze = gaslampMaze;
  const base = createRound({ maze, index: buildMazeIndex(maze), config: DEFAULT_CONFIG }, 0);
  const c = maze.corridors[0]!;
  const at = (distance: number) => ({ kind: "corridor" as const, corridorId: c.id, distance });
  const prev = { ...base, woody: { ...base.woody, pos: at(1) }, wolfy: { ...base.wolfy, pos: at(2) } };
  const state = {
    ...prev,
    tick: 30,
    woody: { ...prev.woody, pos: at(4), heading: { x: 0, y: 1 } },
    wolfy: { ...prev.wolfy, pos: at(6) },
  };
  return { prev: deepFreeze(prev), state: deepFreeze(state) };
}

describe("updateScene", () => {
  for (const reduceMotion of [false, true]) {
    it(gaslampName(`does not throw or write a deep-frozen state (reduce motion ${reduceMotion})`), () => {
      const s = states();
      if (!s || !gaslampMaze) return;
      const copy = JSON.stringify(s.state);
      const scene = buildScene(gaslampMaze);
      expect(() => updateScene(scene, s.prev, s.state, 0.5, reduceMotion, 30)).not.toThrow();
      expect(JSON.stringify(s.state)).toBe(copy);
      if (reduceMotion) expect(scene.props.bats.count).toBe(0);
      else expect(scene.props.bats.count).toBe(6);
    });
  }

  it(gaslampName("3D actor position equals interpolatedXY"), () => {
    const s = states();
    if (!s || !gaslampMaze) return;
    const scene = buildScene(gaslampMaze);
    for (const alpha of [0, 0.3, 1]) {
      updateScene(scene, s.prev, s.state, alpha, false, 30);
      for (const [which, rig] of [["woody", scene.woody], ["wolfy", scene.wolfy]] as const) {
        const want = interpolatedXY(scene.index, s.prev, s.state, which, alpha);
        const got = toLocal(rig.root.position);
        expect(got.x).toBeCloseTo(want.x, 9);
        expect(got.y).toBeCloseTo(want.y, 9);
      }
    }
  });

  it(gaslampName("writes a disc per actor, scales actors from the view and rewrites pickups on refit"), () => {
    const s = states();
    if (!s || !gaslampMaze) return;
    const scene = buildScene(gaslampMaze);
    // Before the first refit the factor is 1.
    updateScene(scene, s.prev, s.state, 0.5, true, 30);
    expect(scene.woody.inner.scale.x).toBeCloseTo(WOODY_SCALE, 9);
    expect(scene.wolfy.inner.scale.y).toBeCloseTo(WOLFY_SCALE, 9);

    const size = { width: 1280, height: 720 };
    const pose = fitCamera(scene.data.extent, size, RENDER3D_MARGIN, TILT_DEG);
    expect(pose.tiltDeg).toBeCloseTo(35, 0);
    applyView(scene, pose, size);
    const before = scene.props.treats.mesh.instanceMatrix.version;
    updateScene(scene, s.prev, s.state, 0.5, true, 30);
    expect(scene.props.treats.mesh.instanceMatrix.version).toBeGreaterThan(before);
    expect(scene.pickupScales.treat).toBeGreaterThan(1);

    const wp = scene.woody.root.position;
    const fp = scene.wolfy.root.position;
    const wf = actorScaleFactor(pose, size, wp.x, wp.z, WOODY_HEIGHT, footprintDiameter("woody") * WOODY_SCALE);
    const ff = actorScaleFactor(pose, size, fp.x, fp.z, WOLFY_HEIGHT, footprintDiameter("active") * WOLFY_SCALE);
    expect(wf).toBeGreaterThan(1);
    expect(scene.woody.inner.scale.x).toBeCloseTo(WOODY_SCALE * wf, 9);
    expect(scene.wolfy.inner.scale.y).toBeCloseTo(WOLFY_SCALE * ff, 9);

    const m = new Matrix4();
    const pos = new Vector3();
    const scl = new Vector3();
    const q = new Quaternion();
    const discs = [[wp, footprintDiameter("woody") * WOODY_SCALE, wf], [fp, footprintDiameter("active") * WOLFY_SCALE, ff]] as const;
    discs.forEach(([p, foot, f], i) => {
      scene.discs.mesh.getMatrixAt(i, m);
      m.decompose(pos, q, scl);
      // Instance matrices are Float32.
      expect(pos.x).toBeCloseTo(p.x, 3);
      expect(pos.z).toBeCloseTo(p.z, 3);
      expect(scl.x * 2).toBeCloseTo(discDiameter(foot, f), 3);
    });
    expect(scene.discs.colours).toEqual([WOODY_DISC_COLOUR, WOLFY_DISC_COLOUR]);
    expect(scene.scene.children).toContain(scene.discs.mesh);
  });

  it(gaslampName("eaten treats leave the draw count and the budget holds after an update"), () => {
    const s = states();
    if (!s || !gaslampMaze) return;
    const scene = buildScene(gaslampMaze);
    const eaten = s.state.treatsEaten.map((_, i) => i === 0);
    const state = deepFreeze({ ...s.state, treatsEaten: eaten, treatsLeft: eaten.length - 1 });
    updateScene(scene, s.prev, state, 1, false, 30);
    expect(scene.props.treats.mesh.count).toBe(eaten.length - 1);
    const stats = countScene(scene.scene);
    expect(stats.drawCalls).toBeLessThanOrEqual(40);
    expect(stats.triangles).toBeLessThanOrEqual(120_000);
  });
});
