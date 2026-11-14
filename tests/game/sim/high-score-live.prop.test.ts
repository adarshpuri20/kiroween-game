// Feature: game-loop, Property 25: Live high score
// **Validates: Requirements 2.4, 2.5, 3.10, 13.7, 18.9**
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { createRound } from "../../../game/sim/state";
import type { GameState } from "../../../game/sim/state";
import { propConfig } from "../../support/prop-config";
import { makeCtx, runSim, simEventsArb } from "../../support/sim-run";
import { syntheticMazeArb } from "../../support/synthetic-maze";

const playing = (state: GameState): GameState => ({
  ...state,
  screen: "playing",
  timers: { ...state.timers, countdown: 0, grace: 0 },
});

describe("Property 25: Live high score", () => {
  it("highScore is max(initial, scores so far), with one Effect in each Tick it rises", () => {
    const tally = { rises: 0 };
    fc.assert(
      fc.property(
        syntheticMazeArb,
        // Forced low branch: with initialHigh 0, any Treat eaten raises the high score.
        fc.oneof(fc.constant(0), fc.integer({ min: 0, max: 400 })),
        fc.oneof(fc.constant(true), fc.boolean()),
        fc.double({ min: 0, max: 1, noNaN: true }),
        simEventsArb(),
        (maze, initialHigh, nearTreat, pick, events) => {
          const ctx = makeCtx(maze);
          let round = playing(createRound(ctx, initialHigh));
          // Often start Woody just before a Treat, heading toward it, so the score actually rises.
          const treat = maze.treats[Math.floor(pick * maze.treats.length) % maze.treats.length];
          if (nearTreat && treat !== undefined) {
            round = {
              ...round,
              woody: {
                pos: { kind: "corridor", corridorId: treat.corridorId, distance: Math.max(0.001, treat.distance - 2) },
                dir: 1,
                heading: { x: 1, y: 0 },
                arrivedBy: null, trail: [],
              },
            };
          }
          const run = runSim(ctx, round, events);
          let prev = run.initial;
          let expected = initialHigh;
          for (const [i, s] of run.states.entries()) {
            expected = Math.max(expected, s.score);
            expect(s.highScore).toBe(expected);
            expect(s.highScore).toBeGreaterThanOrEqual(s.score);
            expect(s.highScore).toBeGreaterThanOrEqual(prev.highScore);
            expect(s.highScoreAtStart).toBe(initialHigh);
            const fx = run.effects[i];
            if (fx === undefined) throw new Error(`missing effects for tick ${i}`);
            if (s.highScore > prev.highScore) {
              tally.rises += 1;
              expect(fx).toEqual([{ kind: "highScore", neighbourhoodId: maze.neighbourhoodId, value: s.highScore }]);
            } else {
              expect(fx.filter((e) => e.kind === "highScore")).toEqual([]);
            }
            prev = s;
          }
          expect(run.final.highScore).toBeGreaterThanOrEqual(run.final.score);
        },
      ),
      propConfig("Property 25: Live high score"),
    );
    // Guard against a vacuous run: some runs must pass the stored high score.
    expect(tally.rises).toBeGreaterThan(0);
  });
});
