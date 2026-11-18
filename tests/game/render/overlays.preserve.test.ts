// Preservation (playtest-fixes task 2). Observed on unfixed code; must pass before and after the fix.
// The old attribution behaviour is deliberately not locked in (Forest's decision: HTML only).
// **Validates: Requirements 3.2, 3.5**
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG } from "../../../game/config";
import {
  NEW_HIGH_SCORE_TEXT,
  PAUSED_TEXT,
  drawGameOver,
  drawOverlay,
  drawStageCleared,
  shownHighScore,
} from "../../../game/render/overlays";
import type { GameState } from "../../../game/sim/state";
import { heldMonsters } from "../../support/monsters";
import { propConfig } from "../../support/prop-config";
import { createRecordingCtx } from "../../support/recording-ctx";

const size = { width: 800, height: 600 };

function makeState(over: Partial<GameState> = {}): GameState {
  return {
    screen: "playing",
    tick: 0,
    resetEpoch: 0,
    score: 120,
    highScore: 500,
    highScoreAtStart: 500,
    lives: 3,
    woody: { pos: { kind: "junction", junctionId: 0 }, dir: 1, heading: { x: 0, y: 0 }, arrivedBy: null, trail: [] },
    monsters: heldMonsters(),
    beat: { index: 0, phase: 0 },
    chain: 0,
    releaseClock: 0,
    treatsEaten: [],
    powerUpsTaken: [],
    treatsLeft: 0,
    input: null,
    timers: { countdown: 180, grace: 0, frightened: 0, stageClear: 0, deathBeat: 0 },
    ...over,
  };
}

describe("overlay preservation", () => {
  it("NEW_HIGH_SCORE_TEXT is exported from overlays with the exact text", () => {
    expect(NEW_HIGH_SCORE_TEXT).toBe("New high score!");
  });

  it("drawGameOver still draws heading, scores, stage name and the new-high-score line", () => {
    const ctx = createRecordingCtx();
    drawGameOver(ctx, makeState({ score: 600, highScore: 600, highScoreAtStart: 500 }), "Gaslamp", size);
    expect(ctx.texts()).toEqual(["Game over", "Final score 600", "High score 600", "Gaslamp", NEW_HIGH_SCORE_TEXT]);
  });

  it("drawStageCleared still draws heading, score and stage name", () => {
    const ctx = createRecordingCtx();
    drawStageCleared(ctx, makeState({ score: 777 }), "Gaslamp", size);
    expect(ctx.texts()).toEqual(["Stage cleared!", "Score 777", "Gaslamp"]);
  });

  it("drawOverlay countdown draws the number only, with no dim layer", () => {
    for (const [ticks, expected] of [[180, "3"], [120, "2"], [60, "1"], [1, "1"]] as const) {
      const ctx = createRecordingCtx();
      drawOverlay(
        ctx,
        makeState({ screen: "countdown", timers: { ...makeState().timers, countdown: ticks } }),
        "Gaslamp",
        size,
        DEFAULT_CONFIG,
      );
      expect(ctx.texts()).toEqual([expected]);
      expect(ctx.named("fillRect")).toEqual([]);
    }
  });

  it("drawOverlay paused draws the dim layer and the paused text", () => {
    const ctx = createRecordingCtx();
    drawOverlay(ctx, makeState({ screen: "paused" }), "Gaslamp", size, DEFAULT_CONFIG);
    expect(ctx.texts()).toEqual([PAUSED_TEXT]);
    expect(ctx.named("fillRect").length).toBe(1);
  });

  it("drawOverlay on playing draws nothing", () => {
    const ctx = createRecordingCtx();
    drawOverlay(ctx, makeState({ screen: "playing" }), "Gaslamp", size, DEFAULT_CONFIG);
    expect(ctx.texts()).toEqual([]);
    expect(ctx.named("fillRect")).toEqual([]);
  });

  it("shownHighScore is max(highScore, score) for any scores", () => {
    fc.assert(
      fc.property(fc.nat(1_000_000), fc.nat(1_000_000), (score, highScore) => {
        expect(shownHighScore(makeState({ score, highScore }))).toBe(Math.max(score, highScore));
      }),
      propConfig("shownHighScore preserved"),
    );
  });

  it("drawGameOver shows the new-high-score line exactly when score > highScoreAtStart", () => {
    fc.assert(
      fc.property(fc.nat(100000), fc.nat(100000), fc.nat(100000), (score, highScore, atStart) => {
        const ctx = createRecordingCtx();
        drawGameOver(ctx, makeState({ score, highScore, highScoreAtStart: atStart }), "G", size);
        expect(ctx.texts().includes(NEW_HIGH_SCORE_TEXT)).toBe(score > atStart);
      }),
      propConfig("game over new high score preserved"),
    );
  });
});
