import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG } from "../../../game/config";
import { drawHud } from "../../../game/render/hud";
import { drawHudLayer, HUD_STRIP_COLOUR } from "../../../game/render/hud-layer";
import { drawOverlay } from "../../../game/render/overlays";
import { createRound, type GameState, type SimContext } from "../../../game/sim/state";
import { buildMazeIndex } from "../../../planner/maze-index";
import { createRecordingCtx } from "../../support/recording-ctx";
import { buildSyntheticMaze } from "../../support/synthetic-maze";

const maze = buildSyntheticMaze({ cols: 3, rows: 3, spacing: 40, seed: 1 });
const sim: SimContext = { maze, index: buildMazeIndex(maze), config: DEFAULT_CONFIG };
const state: GameState = { ...createRound(sim, 0), screen: "playing" };
const size = { width: 800, height: 600 };

describe("drawHudLayer", () => {
  it("makes the same calls as drawHud then drawOverlay, once per frame", () => {
    const layer = createRecordingCtx();
    drawHudLayer(layer, state, "Stage", size, DEFAULT_CONFIG);
    const direct = createRecordingCtx();
    drawHud(direct, state, "Stage", size, DEFAULT_CONFIG);
    drawOverlay(direct, state, "Stage", size, DEFAULT_CONFIG);
    expect(layer.names()).toEqual(direct.names());
    expect(layer.texts()).toEqual(direct.texts());
    expect(layer.texts().filter((t) => t.startsWith("Score"))).toHaveLength(1);
  });

  it("draws the top strip only when overlayStrip is true", () => {
    const off = createRecordingCtx();
    drawHudLayer(off, state, "Stage", size, DEFAULT_CONFIG);
    expect(off.named("set:fillStyle").map((c) => c.args[0])).not.toContain(HUD_STRIP_COLOUR);
    const on = createRecordingCtx();
    drawHudLayer(on, state, "Stage", size, DEFAULT_CONFIG, true);
    expect(on.named("set:fillStyle")[0]?.args[0]).toBe(HUD_STRIP_COLOUR);
    expect(on.texts()).toEqual(off.texts());
  });
});
