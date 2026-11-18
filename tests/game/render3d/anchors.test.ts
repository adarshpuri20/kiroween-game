// monster-agents task 9.3: Renderer_3D bubble anchors (pure function; no GL context needed).
// **Validates: Requirements 13.4, 13.9, 18.14**
import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG } from "../../../game/config";
import { interpolatedXY } from "../../../game/render/interpolate";
import { monsterAnchors3d } from "../../../game/render3d/anchors";
import { fitCamera, projectToCanvas, RENDER3D_MARGIN, TILT_DEG } from "../../../game/render3d/camera";
import { MONSTER_HEIGHTS } from "../../../game/render3d/monster-rigs";
import { toScene } from "../../../game/render3d/world";
import { createRound, type GameState, type SimContext } from "../../../game/sim/state";
import { buildMazeIndex } from "../../../planner/maze-index";
import { mazeExtent } from "../../../game/render/extent";
import { buildSyntheticMaze } from "../../support/synthetic-maze";
import { FROZEN_MONSTER_ANCHORS, TEST_VIEWPORTS } from "../../support/test-viewports";

const maze = buildSyntheticMaze({ cols: 3, rows: 3, spacing: 40, seed: 1 });
const index = buildMazeIndex(maze);
const sim: SimContext = { maze, index, config: DEFAULT_CONFIG };
// resetEpoch 1 skips the opening camera move, which has no anchors by design.
const base: GameState = { ...createRound(sim, 0), screen: "playing", resetEpoch: 1 };
const canvas = { width: 1280, height: 720 };
const pose = fitCamera(mazeExtent(maze), canvas, RENDER3D_MARGIN, TILT_DEG);
const lastJ = maze.junctions[maze.junctions.length - 1]!.id;

function moved(junctionId: number): GameState {
  const pos = { kind: "junction", junctionId } as const;
  return { ...base, monsters: base.monsters.map((m, i) => (i === 1 ? { ...m, pos } : m)) };
}

describe("monsterAnchors3d", () => {
  it("is above the head: higher on screen than the monster's ground point at the interpolated position", () => {
    const cur = moved(lastJ);
    const anchors = monsterAnchors3d(index, pose, canvas, DEFAULT_CONFIG, base, cur, 0.5, false);
    expect(anchors).toHaveLength(4);
    const xy = interpolatedXY(index, base, cur, 1, 0.5);
    const at = toScene(xy.x, xy.y, 0);
    const ground = projectToCanvas(pose, canvas, at)!;
    expect(anchors[1]).not.toBeNull();
    expect(Math.abs(anchors[1]!.x - ground.x)).toBeLessThan(20); // perspective leans the vertical a little
    expect(anchors[1]!.y).toBeLessThan(ground.y);
    // Taller than the model at scale 1, since the actor factor only enlarges it.
    const one = projectToCanvas(pose, canvas, { x: at.x, y: MONSTER_HEIGHTS[1]!, z: at.z })!;
    expect(anchors[1]!.y).toBeLessThanOrEqual(one.y + 1e-6);
  });

  it("follows the interpolated position (alpha 0 differs from alpha 1)", () => {
    // A 5 m step along one corridor (a jump between junctions is a wrap and shows the current position, task 8.16).
    const c = maze.corridors[0]!;
    const at = (distance: number): GameState => ({
      ...base, monsters: base.monsters.map((m, i) => (i === 1 ? { ...m, pos: { kind: "corridor", corridorId: c.id, distance } } : m)),
    });
    const a0 = monsterAnchors3d(index, pose, canvas, DEFAULT_CONFIG, at(0), at(5), 0, false)[1]!;
    const a1 = monsterAnchors3d(index, pose, canvas, DEFAULT_CONFIG, at(0), at(5), 1, false)[1]!;
    expect(a0.x === a1.x && a0.y === a1.y).toBe(false);
  });

  it("is null when the head is off screen", () => {
    const away = {
      ...pose,
      position: { ...pose.position, x: pose.position.x + 100000 },
      target: { ...pose.target, x: pose.target.x + 100000 },
    };
    const out = monsterAnchors3d(index, away, canvas, DEFAULT_CONFIG, base, base, 0, false);
    expect(out.every((a) => a === null)).toBe(true);
  });

  TEST_VIEWPORTS.forEach((vp, v) => {
    it(`bubble anchors stay within 1 CSS pixel of the frozen values at ${vp.width}x${vp.height}`, () => {
      const c = { width: vp.width, height: vp.height };
      const p = fitCamera(mazeExtent(maze), c, RENDER3D_MARGIN, TILT_DEG);
      const anchors = monsterAnchors3d(index, p, c, DEFAULT_CONFIG, base, base, 0, false);
      anchors.forEach((a, i) => {
        expect(a).not.toBeNull();
        expect(Math.abs(a!.x - FROZEN_MONSTER_ANCHORS[v]![i]![0])).toBeLessThanOrEqual(1);
        expect(Math.abs(a!.y - FROZEN_MONSTER_ANCHORS[v]![i]![1])).toBeLessThanOrEqual(1);
      });
    });
  });

  it("is null for every monster during the opening camera move", () => {
    const early: GameState = { ...base, resetEpoch: 0, tick: 0 };
    expect(monsterAnchors3d(index, pose, canvas, DEFAULT_CONFIG, early, early, 0, false).every((a) => a === null)).toBe(true);
  });
});
