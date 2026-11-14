// monster-agents task 9.3: Renderer_2D monsterAnchors.
// **Validates: Requirements 13.4, 13.9, 18.14**
import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG } from "../../../game/config";
import { RENDER_MARGIN, mazeExtent } from "../../../game/render/extent";
import { interpolatedXY } from "../../../game/render/interpolate";
import { fitTransform, toScreen } from "../../../game/render/layout";
import { createRenderer } from "../../../game/render/renderer";
import { actorRadius } from "../../../game/render/sizes";
import { createRound, type GameState, type SimContext } from "../../../game/sim/state";
import { buildMazeIndex } from "../../../planner/maze-index";
import { createRecordingCtx } from "../../support/recording-ctx";
import { buildSyntheticMaze } from "../../support/synthetic-maze";

const maze = buildSyntheticMaze({ cols: 3, rows: 3, spacing: 40, seed: 1 });
const index = buildMazeIndex(maze);
const sim: SimContext = { maze, index, config: DEFAULT_CONFIG };
const base: GameState = { ...createRound(sim, 0), screen: "playing" };

function make(width: number, height: number) {
  const renderer = createRenderer({
    maze, index, config: DEFAULT_CONFIG, stageName: "Test",
    createCanvas: (w, h) => {
      const rec = createRecordingCtx({ width: w, height: h });
      return { width: w, height: h, getContext: () => rec };
    },
  });
  renderer.resize(createRecordingCtx(), width, height, 1);
  return renderer;
}

function withMonster0At(junctionId: number): GameState {
  const pos = { kind: "junction", junctionId } as const;
  return { ...base, monsters: base.monsters.map((m, i) => (i === 0 ? { ...m, pos } : m)) };
}

describe("Renderer_2D monsterAnchors", () => {
  const last = maze.junctions[maze.junctions.length - 1]!.id;

  it("puts the anchor one sprite radius above the interpolated position, one per monster", () => {
    const r = make(800, 600);
    const cur = withMonster0At(last);
    const alpha = 0.4;
    const anchors = r.monsterAnchors(cur, alpha, base);
    expect(anchors).toHaveLength(cur.monsters.length);
    const fit = fitTransform(mazeExtent(maze), { width: 800, height: 600 }, RENDER_MARGIN);
    const xy = interpolatedXY(index, base, cur, 0, alpha);
    const p = toScreen(fit, xy.x, xy.y);
    expect(anchors[0]!.x).toBeCloseTo(p.x, 9);
    expect(anchors[0]!.y).toBeCloseTo(p.y - actorRadius(fit.scale), 9);
    expect(anchors[0]!.y).toBeLessThan(p.y);
  });

  it("uses the prev of the last draw when none is given", () => {
    const r = make(800, 600);
    const cur = withMonster0At(last);
    r.draw(createRecordingCtx(), base, cur, 0.5);
    expect(r.monsterAnchors(cur, 0.5)).toEqual(r.monsterAnchors(cur, 0.5, base));
  });

  it("is null for a monster whose head is off the canvas", () => {
    const r = make(800, 600);
    const cur = withMonster0At(last);
    r.resize(createRecordingCtx(), 800, 600, 1);
    // A 1 px tall canvas leaves nothing visible but the clamp keeps the fit finite: the head is above y = 0.
    const tiny = make(40, 1);
    expect(tiny.monsterAnchors(cur, 0, base).every((a) => a === null)).toBe(true);
    expect(r.monsterAnchors(cur, 0, base)[0]).not.toBeNull();
  });
});
