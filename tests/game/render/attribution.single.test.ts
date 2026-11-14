// Bug condition exploration (playtest-fixes task 1, Forest's decision): the attribution is shown
// once, by the HTML element. The canvas must not draw it on any screen.
// Fails on unfixed code: the renderer calls drawAttribution every frame.
// **Validates: Requirements 2.7**
import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG } from "../../../game/config";
import { ATTRIBUTION_TEXT } from "../../../game/render/overlays";
import { createRenderer } from "../../../game/render/renderer";
import { createRound, type GameState, type Screen, type SimContext } from "../../../game/sim/state";
import { buildMazeIndex } from "../../../planner/maze-index";
import { buildSyntheticMaze } from "../../support/synthetic-maze";
import { createRecordingCtx } from "../../support/recording-ctx";

const maze = buildSyntheticMaze({ cols: 3, rows: 3, spacing: 40, seed: 1 });
const sim: SimContext = { maze, index: buildMazeIndex(maze), config: DEFAULT_CONFIG };
const screens: Screen[] = ["countdown", "playing", "paused", "stageCleared", "gameOver"];

describe("renderer attribution", () => {
  for (const screen of screens) {
    it(`draws no attribution text on the canvas on ${screen}`, () => {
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
      renderer.resize(ctx, 800, 600, 1);
      ctx.clear();
      const state: GameState = { ...createRound(sim, 0), screen };
      renderer.draw(ctx, state, state, 1);
      expect(ctx.texts().filter((t) => t.includes("OpenStreetMap"))).toEqual([]);
      expect(ctx.texts()).not.toContain(ATTRIBUTION_TEXT);
    });
  }
});
