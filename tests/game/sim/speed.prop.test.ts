import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { ticks } from "../../../game/config";
import { type GameState, type SimContext, createRound } from "../../../game/sim/state";
import { planRoute } from "../../../planner/plan-route";
import type { Position } from "../../../planner/types";
import { gaslampAvailable, gaslampMaze, gaslampName } from "../../support/gaslamp";
import { propConfig } from "../../support/prop-config";
import { makeCtx, runSim, simEventsArb } from "../../support/sim-run";
import { syntheticMazeArb } from "../../support/synthetic-maze";

// Feature: game-loop, Property 2: Woody's speed is constant
// **Validates: Requirements 4.2, 4.3, 4.5, 4.12, 6.3**

const TOLERANCE = 1e-9;

/** Path distance between two Positions: sum of the unrounded Traversal lengths of the shortest route. */
function pathDistance(ctx: SimContext, a: Position, b: Position): number {
  const plan = planRoute(ctx.index, a, b);
  if (!plan.ok) throw new Error(`planner error: ${JSON.stringify(plan.error)}`);
  return plan.value.steps.reduce((sum, s) => sum + Math.abs(s.toDistance - s.fromDistance), 0);
}

const scenarioArb = fc.record({
  maze: syntheticMazeArb,
  events: simEventsArb(),
  skipCountdown: fc.boolean(),
});

const gaslampScenarioArb = fc.record({
  events: simEventsArb(),
  skipCountdown: fc.boolean(),
});

function checkSpeed(ctx: SimContext, events: Parameters<typeof runSim>[2], skipCountdown: boolean): void {
        const budget = ctx.config.woodySpeed / ctx.config.tickRate;
        const round = createRound(ctx, 0);
        const initial: GameState = skipCountdown
          ? { ...round, screen: "playing", timers: { ...round.timers, countdown: 0, grace: ticks(ctx.config, ctx.config.seconds.grace) } }
          : round;
        const run = runSim(ctx, initial, events);

        let prev = run.initial;
        for (const next of run.states) {
          const reset = next.resetEpoch !== prev.resetEpoch;
          const unpaused = prev.screen === "paused" && next.screen !== "paused";
          if (!reset && !unpaused) {
            if (prev.screen === "playing" && next.screen !== "paused") {
              // A playing Tick. Game over ends the round, so only check the other outcomes.
              if (next.screen !== "gameOver") {
                const travelled = pathDistance(ctx, prev.woody.pos, next.woody.pos);
                const stopped = prev.woody.pos.kind === "junction" && travelled === 0;
                if (!stopped) {
                  if (travelled < budget - TOLERANCE) {
                    // Only a stop on a Junction (Dead_End, nothing to turn into) may use less than the step.
                    expect(next.woody.pos.kind).toBe("junction");
                  } else {
                    expect(Math.abs(travelled - budget)).toBeLessThanOrEqual(TOLERANCE);
                  }
                  expect(travelled).toBeLessThanOrEqual(budget + TOLERANCE);
                }
              }
            } else {
              // Countdown, paused, stageCleared, gameOver, or a Tick that paused: Position unchanged.
              expect(next.woody.pos).toEqual(prev.woody.pos);
            }
          }
          prev = next;
        }
}

describe("Property 2: Woody's speed is constant", () => {
  it("moves exactly woodySpeed / tickRate per playing Tick when not stopped, and stays put on other Screens", () => {
    fc.assert(
      fc.property(scenarioArb, ({ maze, events, skipCountdown }) => {
        checkSpeed(makeCtx(maze), events, skipCountdown);
      }),
      propConfig("Property 2: Woody's speed is constant"),
    );
  });

  it.skipIf(!gaslampAvailable)(gaslampName("holds on the Gaslamp Maze"), () => {
    const ctx = makeCtx(gaslampMaze!);
    fc.assert(
      fc.property(gaslampScenarioArb, ({ events, skipCountdown }) => {
        checkSpeed(ctx, events, skipCountdown);
      }),
      propConfig("Property 2: Woody's speed is constant (Gaslamp)"),
    );
  }, 60000);
});
