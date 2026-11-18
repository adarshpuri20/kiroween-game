import { describe, expect, it } from "vitest";
import { buildMazeIndex } from "../../../planner/maze-index";
import { DEFAULT_CONFIG } from "../../../game/config";
import { createRenderer } from "../../../game/render/renderer";
import { ATTRIBUTION_TEXT } from "../../../game/render/overlays";
import { createRound, type GameState, type SimContext } from "../../../game/sim/state";
import { buildSyntheticMaze } from "../../support/synthetic-maze";
import { createRecordingCtx, type RecordingCtx } from "../../support/recording-ctx";

const maze = buildSyntheticMaze({ cols: 3, rows: 3, spacing: 40, seed: 1 });
const sim: SimContext = { maze, index: buildMazeIndex(maze), config: DEFAULT_CONFIG };

function setup() {
  const renderer = createRenderer({
    maze,
    index: sim.index,
    config: DEFAULT_CONFIG,
    stageName: "Test Stage",
    createCanvas: (width, height) => {
      const rec = createRecordingCtx({ width, height });
      return { width, height, getContext: () => rec };
    },
  });
  const ctx = createRecordingCtx();
  renderer.resize(ctx, 800, 600, 2);
  ctx.clear();
  return { renderer, ctx };
}

function count(ctx: RecordingCtx, name: string): number {
  return ctx.named(name).length;
}

const base = (): GameState => ({ ...createRound(sim, 0), screen: "playing" });

describe("renderer", () => {
  it("does not draw eaten Treats", () => {
    const { renderer, ctx } = setup();
    const s = base();
    renderer.draw(ctx, s, s, 1);
    const all = count(ctx, "fillRect");
    ctx.clear();
    const eaten = { ...s, treatsEaten: s.treatsEaten.map((_, i) => i === 0) };
    renderer.draw(ctx, eaten, eaten, 1);
    expect(count(ctx, "fillRect")).toBe(all - 1);
  });

  it("does not draw taken Power_Ups", () => {
    const { renderer, ctx } = setup();
    const s = base();
    expect(maze.powerUps.length).toBeGreaterThan(0);
    renderer.draw(ctx, s, s, 1);
    const all = count(ctx, "ellipse");
    ctx.clear();
    const taken = { ...s, powerUpsTaken: s.powerUpsTaken.map((_, i) => i === 0) };
    renderer.draw(ctx, taken, taken, 1);
    expect(count(ctx, "ellipse")).toBe(all - 3);
  });

  it("sets the DPR transform and does not draw the attribution on the canvas", () => {
    const { renderer, ctx } = setup();
    const s = base();
    renderer.draw(ctx, s, s, 1);
    expect(ctx.named("setTransform")[0]?.args).toEqual([2, 0, 0, 2, 0, 0]);
    expect(ctx.texts()).not.toContain(ATTRIBUTION_TEXT);
  });

  it("interpolates Woody within an epoch but not across a reset", () => {
    const { renderer, ctx } = setup();
    const other = maze.junctions.find((j) => j.id !== maze.puppyStart);
    if (!other) throw new Error("need two junctions");
    const s = base();
    const allEaten = {
      ...s,
      treatsEaten: s.treatsEaten.map(() => true),
      powerUpsTaken: s.powerUpsTaken.map(() => true),
    };
    // A 5 m step along one corridor: a jump between junctions (40 m) is a wrap and is shown at once (task 8.16).
    const c = maze.corridors[0]!;
    const at = (distance: number): GameState => ({
      ...allEaten, woody: { ...allEaten.woody, pos: { kind: "corridor", corridorId: c.id, distance } },
    });
    const prev: GameState = at(0);
    const cur: GameState = at(5);
    // With every pickup gone, the first arc is Woody's head.
    const headX = (p: GameState, c: GameState, a: number): number => {
      ctx.clear();
      renderer.draw(ctx, p, c, a);
      return ctx.named("arc")[0]?.args[0] as number;
    };
    const x0 = headX(prev, cur, 0);
    const x1 = headX(prev, cur, 1);
    const xMid = headX(prev, cur, 0.5);
    expect(x0).not.toBe(x1);
    expect(xMid).toBeCloseTo((x0 + x1) / 2, 6);
    const reset = { ...cur, resetEpoch: cur.resetEpoch + 1 };
    expect(headX(prev, reset, 0)).toBeCloseTo(x1, 6);
    expect(headX(prev, reset, 0.5)).toBeCloseTo(x1, 6);
  });

  it("does not mutate the states, and resize leaves them alone", () => {
    const { renderer, ctx } = setup();
    const prev = base();
    const state = { ...base(), tick: 5 };
    const before = JSON.stringify([prev, state]);
    renderer.draw(ctx, prev, state, 0.5);
    renderer.resize(ctx, 500, 400, 1);
    renderer.draw(ctx, prev, state, 0.5);
    expect(JSON.stringify([prev, state])).toBe(before);
    expect(renderer.size).toEqual({ width: 500, height: 400 });
  });
});
