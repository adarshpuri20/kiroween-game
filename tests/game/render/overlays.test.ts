import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG } from "../../../game/config";
import { drawHud } from "../../../game/render/hud";
import {
  ATTRIBUTION_TEXT,
  NEW_HIGH_SCORE_TEXT,
  drawAttribution,
  drawCountdown,
  drawGameOver,
  drawOverlay,
  drawPaused,
  drawStageCleared,
} from "../../../game/render/overlays";
import { palette } from "../../../game/render/palette";
import type { GameState } from "../../../game/sim/state";
import { heldMonsters } from "../../support/monsters";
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

describe("overlays", () => {
  it("draws the countdown number 3, 2, 1", () => {
    const seen: string[] = [];
    for (const t of [180, 120, 60, 1]) {
      const ctx = createRecordingCtx();
      drawCountdown(ctx, makeState({ timers: { ...makeState().timers, countdown: t } }), size, DEFAULT_CONFIG);
      seen.push(...ctx.texts());
    }
    expect(seen).toEqual(["3", "2", "1", "1"]);
  });

  it("the paused overlay dims only and draws no text (the HTML panel has the words)", () => {
    const ctx = createRecordingCtx();
    drawPaused(ctx, size);
    expect(ctx.texts()).toEqual([]);
    expect(ctx.named("fillRect").length).toBe(1);
  });

  it("draws stage cleared with score and Stage name", () => {
    const ctx = createRecordingCtx();
    drawStageCleared(ctx, makeState({ score: 777 }), "Gaslamp", size);
    const texts = ctx.texts().join("|");
    expect(texts).toContain("Stage cleared");
    expect(texts).toContain("777");
    expect(texts).toContain("Gaslamp");
  });

  it("draws game over with final score, high score and Stage name", () => {
    const ctx = createRecordingCtx();
    drawGameOver(ctx, makeState({ score: 120, highScore: 500 }), "Gaslamp", size);
    const texts = ctx.texts().join("|");
    expect(texts).toContain("Game over");
    expect(texts).toContain("Final score 120");
    expect(texts).toContain("High score 500");
    expect(texts).toContain("Gaslamp");
  });

  it("shows the new high score message only when the score beat the starting high score", () => {
    const beat = createRecordingCtx();
    drawGameOver(beat, makeState({ score: 600, highScore: 600, highScoreAtStart: 500 }), "G", size);
    expect(beat.texts()).toContain(NEW_HIGH_SCORE_TEXT);

    for (const score of [500, 499, 0]) {
      const ctx = createRecordingCtx();
      drawGameOver(ctx, makeState({ score, highScore: 500, highScoreAtStart: 500 }), "G", size);
      expect(ctx.texts()).not.toContain(NEW_HIGH_SCORE_TEXT);
    }
  });

  it("game over never shows a high score below the score", () => {
    for (const [score, highScore] of [[0, 0], [10, 5], [900, 900], [50, 700]] as const) {
      const ctx = createRecordingCtx();
      drawGameOver(ctx, makeState({ score, highScore }), "G", size);
      const line = ctx.texts().find((t) => t.startsWith("High score "));
      expect(line).toBeDefined();
      expect(Number(line!.slice("High score ".length))).toBeGreaterThanOrEqual(score);
    }
  });

  it("draws the attribution bottom-right at 14 px in the palette text colour", () => {
    const ctx = createRecordingCtx();
    drawAttribution(ctx, size);
    expect(ctx.texts()).toEqual([ATTRIBUTION_TEXT]);
    expect(ATTRIBUTION_TEXT).toBe("\u00a9 OpenStreetMap contributors");
    expect(ctx.last("font")).toBe("14px sans-serif");
    expect(ctx.last("fillStyle")).toBe(palette.text);
    expect(ctx.last("textAlign")).toBe("right");
    const call = ctx.named("fillText")[0]!;
    expect(call.args[1]).toBeGreaterThan(size.width / 2);
    expect(call.args[2]).toBeGreaterThan(size.height / 2);
  });
});

describe("hud", () => {
  it("draws score, high score, lives, Stage name and hearts", () => {
    const ctx = createRecordingCtx();
    drawHud(ctx, makeState(), "Gaslamp", size, DEFAULT_CONFIG);
    const texts = ctx.texts();
    expect(texts).toContain("Score 120");
    expect(texts).toContain("High score 500");
    expect(texts).toContain("Lives 3");
    expect(texts).toContain("Gaslamp");
    expect(ctx.named("bezierCurveTo").length).toBe(3 * 2);
  });

  it("draws the frightened text and bar only while frightened", () => {
    const off = createRecordingCtx();
    drawHud(off, makeState(), "G", size, DEFAULT_CONFIG);
    expect(off.texts().some((t) => t.startsWith("Frightened"))).toBe(false);

    const on = createRecordingCtx();
    drawHud(on, makeState({ timers: { ...makeState().timers, frightened: 240 } }), "G", size, DEFAULT_CONFIG);
    expect(on.texts()).toContain("Frightened 4s");
    const bar = on.named("fillRect").at(-1)!;
    expect(bar.args[2]).toBeCloseTo(80);
  });
});

// Bug condition exploration (playtest-fixes task 1). The HTML panel shows the result text, so the
// canvas overlay for gameOver and stageCleared must draw only the dim layer. Fails on unfixed code.
describe("drawOverlay under the HTML panel (bug condition)", () => {
  for (const screen of ["gameOver", "stageCleared"] as const) {
    it(`draws only the dim layer on ${screen}`, () => {
      const ctx = createRecordingCtx();
      drawOverlay(ctx, makeState({ screen }), "Gaslamp", size, DEFAULT_CONFIG);
      expect(ctx.named("fillText")).toEqual([]);
      expect(ctx.named("fillRect").length).toBeGreaterThan(0);
    });
  }
});
