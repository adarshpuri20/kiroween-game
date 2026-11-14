// Feature: playtest-fixes, Property 28 (revised): the canvas draws no attribution on any Screen.
// The attribution is shown once, as the HTML #attribution element (Forest's decision, 2026-11-14).
// **Validates: Requirements 2.7, 3.4**
// The renderer handles the five Screen values.
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG } from "../../../game/config";
import { ATTRIBUTION_TEXT } from "../../../game/render/overlays";
import { createRenderer } from "../../../game/render/renderer";
import { createRound, type GameState, type Screen, type SimContext } from "../../../game/sim/state";
import { buildMazeIndex } from "../../../planner/maze-index";
import { propConfig } from "../../support/prop-config";
import { createRecordingCtx } from "../../support/recording-ctx";
import { syntheticMazeArb } from "../../support/synthetic-maze";

const screens: Screen[] = ["countdown", "playing", "paused", "stageCleared", "gameOver"];

const stateArb = (sim: SimContext) =>
  fc
    .record({
      screen: fc.constantFrom(...screens),
      tick: fc.integer({ min: 0, max: 100000 }),
      score: fc.integer({ min: 0, max: 100000 }),
      highScore: fc.integer({ min: 0, max: 100000 }),
      lives: fc.integer({ min: 0, max: 3 }),
      eaten: fc.array(fc.boolean(), { minLength: sim.maze.treats.length, maxLength: sim.maze.treats.length }),
      taken: fc.array(fc.boolean(), {
        minLength: sim.maze.powerUps.length,
        maxLength: sim.maze.powerUps.length,
      }),
      frightened: fc.integer({ min: 0, max: 480 }),
      denWait: fc.integer({ min: 0, max: 180 }),
      countdown: fc.integer({ min: 0, max: 180 }),
      alpha: fc.double({ min: 0, max: 1, noNaN: true }),
    })
    .map((r) => {
      const base = createRound(sim, r.highScore);
      const state: GameState = {
        ...base,
        screen: r.screen,
        tick: r.tick,
        score: r.score,
        lives: r.lives,
        treatsEaten: r.eaten,
        powerUpsTaken: r.taken,
        treatsLeft: r.eaten.filter((e) => !e).length,
        monsters: base.monsters.map((m, i) => (i === 0 ? { ...m, denWait: r.denWait } : m)),
        timers: { ...base.timers, frightened: r.frightened, countdown: r.countdown },
      };
      return { state, alpha: r.alpha };
    });

describe("Property 28: no canvas attribution on any Screen", () => {
  it("draws no attribution on the canvas on any Screen and leaves the Game_State unchanged", () => {
    fc.assert(
      fc.property(
        syntheticMazeArb.chain((maze) => {
          const sim: SimContext = { maze, index: buildMazeIndex(maze), config: DEFAULT_CONFIG };
          return fc.record({ sim: fc.constant(sim), s: stateArb(sim) });
        }),
        ({ sim, s }) => {
          const renderer = createRenderer({
            maze: sim.maze,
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
          const copy = structuredClone(s.state);
          renderer.draw(ctx, s.state, s.state, s.alpha);
          const drawn = ctx.named("fillText").some((c) => c.args[0] === ATTRIBUTION_TEXT);
          return !drawn && ATTRIBUTION_TEXT === "© OpenStreetMap contributors" && isEqual(s.state, copy);
        },
      ),
      propConfig("Property 28: Attribution on every Screen"),
    );
  });

  it("uses the exact attribution text", () => {
    expect(ATTRIBUTION_TEXT).toBe("© OpenStreetMap contributors");
  });
});

function isEqual(a: unknown, b: unknown): boolean {
  try {
    expect(a).toEqual(b);
    return true;
  } catch {
    return false;
  }
}
