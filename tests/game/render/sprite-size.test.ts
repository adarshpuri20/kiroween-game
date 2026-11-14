// Bug condition exploration (playtest-fixes task 1): sprite size on the real Gaslamp maze.
// Fails on unfixed code: actor radius is max(7, 6 × scale), about 7 to 8 px.
// **Validates: Requirements 2.6**
import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG } from "../../../game/config";
import { createRenderer } from "../../../game/render/renderer";
import { createRound, type GameState, type SimContext } from "../../../game/sim/state";
import { buildMazeIndex } from "../../../planner/maze-index";
import { gaslampAvailable, gaslampMaze, gaslampName } from "../../support/gaslamp";
import { createRecordingCtx } from "../../support/recording-ctx";

function frame(width: number, height: number) {
  const maze = gaslampMaze!;
  const sim: SimContext = { maze, index: buildMazeIndex(maze), config: DEFAULT_CONFIG };
  const renderer = createRenderer({
    maze,
    index: sim.index,
    config: DEFAULT_CONFIG,
    stageName: "Gaslamp",
    createCanvas: (w, h) => {
      const rec = createRecordingCtx({ width: w, height: h });
      return { width: w, height: h, getContext: () => rec };
    },
  });
  const ctx = createRecordingCtx();
  renderer.resize(ctx, width, height, 1);
  ctx.clear();
  const base = createRound(sim, 0);
  // Every pickup gone, so the first arc is Woody's head; Wolfy is not frightened or asleep.
  const state: GameState = {
    ...base,
    screen: "playing",
    treatsEaten: base.treatsEaten.map(() => true),
    powerUpsTaken: base.powerUpsTaken.map(() => true),
    timers: { ...base.timers, frightened: 0, denWait: 0 },
  };
  renderer.draw(ctx, state, state, 1);
  return ctx;
}

/** Horizontal span of the first closed polygon drawn with moveTo/lineTo (Wolfy's head). */
function firstPolygonWidth(ctx: ReturnType<typeof createRecordingCtx>): number {
  const xs: number[] = [];
  for (const c of ctx.calls) {
    if (c.name === "moveTo" || c.name === "lineTo") xs.push(c.args[0] as number);
    if (c.name === "closePath" && xs.length > 0) break;
  }
  return Math.max(...xs) - Math.min(...xs);
}

describe("sprite size on the Gaslamp maze", () => {
  for (const [w, h] of [
    [1080, 1729],
    [1280, 720],
  ] as const) {
    it.skipIf(!gaslampAvailable)(gaslampName(`Woody radius >= 8 and Wolfy width >= 16 at ${w} x ${h}`), () => {
      const ctx = frame(w, h);
      const woodyRadius = ctx.named("arc")[0]?.args[2] as number;
      expect(woodyRadius).toBeGreaterThanOrEqual(8);
      expect(firstPolygonWidth(ctx)).toBeGreaterThanOrEqual(16);
    });
  }
});
