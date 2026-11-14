// Task 7.2: updateScene reads state, never writes it, and places actors at the shared interpolated position.
// **Validates: Requirements 7.1, 7.3, 7.4, 13.4, 14.1** (Property 6, 3D half)
import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG } from "../../../game/config";
import { interpolatedXY } from "../../../game/render/interpolate";
import { buildScene, updateScene } from "../../../game/render3d/scene";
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
