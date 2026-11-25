// Task 7.2: updateScene reads state, never writes it, and places actors at the shared interpolated position.
// **Validates: Requirements 7.1, 7.3, 7.4, 13.4, 14.1** (Property 6, 3D half)
import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG } from "../../../game/config";
import { interpolatedXY } from "../../../game/render/interpolate";
import { Matrix4, Quaternion, Vector3 } from "three";
import { WOLFY_HEIGHT, WOODY_HEIGHT } from "../../../game/render3d/actors";
import { WOODY_FOOTPRINT_M } from "../../../game/render3d/characters/woody";
import { fitCamera, RENDER3D_MARGIN, TILT_DEG } from "../../../game/render3d/camera";
import {
  ACTOR_REFERENCE_HEIGHT_M, actorScaleFactor, DISC_MAX_M, discDiameter, WOLFY_DISC_COLOUR, WOODY_DISC_COLOUR,
} from "../../../game/render3d/readability";
import { applyView, buildScene, updateScene } from "../../../game/render3d/scene";
import { MONSTER_HEIGHTS, monsterFootprint } from "../../../game/render3d/monster-rigs";
import { MONSTER_DISC_COLOURS } from "../../../game/render3d/readability";
import { MAX_LAG_M, normaliseAngle } from "../../../game/render3d/smooth-motion";
import { positionToXY } from "../../../planner/maze-index";
import type { Mesh } from "three";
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
  const prev = {
    ...base,
    woody: { ...base.woody, pos: at(1) },
    monsters: base.monsters.map((m, i) => (i === 0 ? { ...m, released: true, pos: at(2) } : m)),
  };
  const state = {
    ...prev,
    tick: 30,
    woody: { ...prev.woody, pos: at(4), heading: { x: 0, y: 1 } },
    monsters: prev.monsters.map((m, i) => (i === 0 ? { ...m, pos: at(6) } : m)),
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

  it(gaslampName("3D actor position equals interpolatedXY under Reduce_Motion and stays within MAX_LAG_M of it otherwise"), () => {
    const s = states();
    if (!s || !gaslampMaze) return;
    for (const reduceMotion of [true, false]) {
      const scene = buildScene(gaslampMaze);
      for (const alpha of [0, 0.3, 1]) {
        updateScene(scene, s.prev, s.state, alpha, reduceMotion, 30);
        for (const [which, rig] of [["woody", scene.woody], [0, scene.wolfy]] as const) {
          const want = interpolatedXY(scene.index, s.prev, s.state, which, alpha);
          const got = toLocal(rig.root.position);
          if (reduceMotion) {
            expect(got.x).toBeCloseTo(want.x, 9);
            expect(got.y).toBeCloseTo(want.y, 9);
          } else {
            expect(Math.hypot(got.x - want.x, got.y - want.y)).toBeLessThanOrEqual(MAX_LAG_M + 1e-9);
          }
        }
      }
    }
  });

  it(gaslampName("writes a disc per actor, scales actors from the view and rewrites pickups on refit"), () => {
    const s = states();
    if (!s || !gaslampMaze) return;
    const scene = buildScene(gaslampMaze);
    // Before the first refit the factor is 1.
    updateScene(scene, s.prev, s.state, 0.5, true, 30);
    expect(scene.woody.inner.scale.x).toBeCloseTo(1, 9);
    expect(scene.wolfy.inner.scale.y).toBeCloseTo(1, 9);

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
    const wf = actorScaleFactor(pose, size, wp.x, wp.z, WOODY_HEIGHT, WOODY_FOOTPRINT_M);
    const ff = actorScaleFactor(pose, size, fp.x, fp.z, ACTOR_REFERENCE_HEIGHT_M, monsterFootprint(0, "active"));
    expect(wf).toBeGreaterThan(1);
    expect(scene.woody.inner.scale.x).toBeCloseTo(wf, 9);
    expect(scene.wolfy.inner.scale.y).toBeCloseTo(ff, 9);

    const m = new Matrix4();
    const pos = new Vector3();
    const scl = new Vector3();
    const q = new Quaternion();
    const discs = [[wp, WOODY_FOOTPRINT_M, wf], [fp, monsterFootprint(0, "active"), ff]] as const;
    discs.forEach(([p, foot, f], i) => {
      scene.discs.mesh.getMatrixAt(scene.discs.base + i, m);
      m.decompose(pos, q, scl);
      // Instance matrices are Float32.
      expect(pos.x).toBeCloseTo(p.x, 3);
      expect(pos.z).toBeCloseTo(p.z, 3);
      expect(scl.x * 2).toBeCloseTo(Math.min(discDiameter(foot, f), DISC_MAX_M), 3);
    });
    expect(scene.discs.colours.slice(scene.discs.base, scene.discs.base + 2)).toEqual([WOODY_DISC_COLOUR, WOLFY_DISC_COLOUR]);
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
    expect(stats.drawCalls).toBeLessThanOrEqual(80);
    expect(stats.triangles).toBeLessThanOrEqual(250_000); // Frame_Budget (visual-pipeline-characters 14.4)
  });
});

// monster-agents task 10.6: four monsters in the scene.
describe("updateScene with four monsters", () => {
  function movingStates(): { prev: GameState; state: GameState } | null {
    if (!gaslampAvailable || !gaslampMaze) return null;
    const maze = gaslampMaze;
    const base = createRound({ maze, index: buildMazeIndex(maze), config: DEFAULT_CONFIG }, 0);
    const c = maze.corridors[0]!;
    const at = (distance: number) => ({ kind: "corridor" as const, corridorId: c.id, distance });
    const prev = { ...base, monsters: base.monsters.map((m, i) => ({ ...m, released: true, pos: at(2 + i) })) };
    const state = { ...prev, tick: 30, monsters: prev.monsters.map((m, i) => ({ ...m, pos: at(5 + 2 * i) })) };
    return { prev: deepFreeze(prev), state: deepFreeze(state) };
  }

  it(gaslampName("each monster faces its movement, uses its own scale and draws one disc colour"), () => {
    const s = movingStates();
    if (!s || !gaslampMaze) return;
    const scene = buildScene(gaslampMaze);
    const size = { width: 1280, height: 720 };
    applyView(scene, fitCamera(scene.data.extent, size, RENDER3D_MARGIN, TILT_DEG), size);
    updateScene(scene, s.prev, s.state, 0.5, true, 30);
    for (let i = 0; i < 4; i++) {
      const before = positionToXY(scene.index, s.prev.monsters[i]!.pos);
      const after = positionToXY(scene.index, s.state.monsters[i]!.pos);
      expect(scene.monsters[i]!.root.rotation.y).toBeCloseTo(normaliseAngle(Math.atan2(after.y - before.y, after.x - before.x)), 9);
      const rig = scene.monsters[i]!;
      const p = rig.root.position;
      const f = actorScaleFactor(
        scene.view!.pose, size, p.x, p.z, ACTOR_REFERENCE_HEIGHT_M, monsterFootprint(i, "active"),
      );
      expect(rig.inner.scale.y).toBeCloseTo(f, 9);
      expect(scene.discs.colours[scene.discs.base + i + 1]).toBe(MONSTER_DISC_COLOURS[i]);
    }
  });

  it(gaslampName("a second update creates no geometry, material or mesh and keeps facing when still"), () => {
    const s = movingStates();
    if (!s || !gaslampMaze) return;
    const scene = buildScene(gaslampMaze);
    updateScene(scene, s.prev, s.state, 0.5, false, 30);
    const meshes = () => {
      const list: unknown[] = [];
      scene.scene.traverse((o) => {
        const m = o as Mesh;
        if (m.isMesh) list.push(m, m.geometry, m.material);
      });
      return list;
    };
    const before = meshes();
    const yaw = scene.monsters.map((r) => r.root.rotation.y);
    updateScene(scene, s.state, s.state, 0.5, false, 31);
    const after = meshes();
    expect(after).toHaveLength(before.length);
    after.forEach((o, i) => expect(o).toBe(before[i]));
    scene.monsters.forEach((r, i) => expect(r.root.rotation.y).toBe(yaw[i]));
  });

  it(gaslampName("frightened tint applies to the body mesh only, never the outline"), () => {
    const s = movingStates();
    if (!s || !gaslampMaze) return;
    const scene = buildScene(gaslampMaze);
    const state = deepFreeze({ ...s.state, timers: { ...s.state.timers, frightened: 100 } });
    updateScene(scene, s.prev, state, 0.5, false, 30);
    const rig = scene.monsters[3]!;
    expect(rig.forms.frightened.visible).toBe(true);
    expect(rig.forms.active.visible).toBe(false);
    expect(rig.tints.frightened!.material).toBe(rig.tintMaterials.pale);
    const outline = rig.forms.frightened.children.find((o) => o.name.endsWith("outline")) as Mesh;
    expect(outline.material).toBe(rig.outlineMaterial);
  });
});
