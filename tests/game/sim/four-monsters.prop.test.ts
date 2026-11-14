// monster-agents task 4.6: determinism with all four monsters in play.
// **Validates: Requirements 9.10, 18.12**
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { createRound, type GameState, type SimContext } from "../../../game/sim/state";
import { gaslampAvailable, gaslampMaze, gaslampName } from "../../support/gaslamp";
import { propConfig } from "../../support/prop-config";
import { makeCtx, runSim, simEventsArb } from "../../support/sim-run";
import { syntheticMazeArb } from "../../support/synthetic-maze";

/** A playing round with no Grace, so the four monsters release at 0, 2, 4 and 6 s. */
function playing(ctx: SimContext): GameState {
  const base = createRound(ctx, 0);
  return { ...base, screen: "playing", timers: { ...base.timers, countdown: 0, grace: 0 } };
}

function checkSame(maze: Parameters<typeof makeCtx>[0], ticks: readonly (readonly import("../../../game/sim/events").InputEvent[])[]): void {
  // Two independent copies of the Maze, so a shared cache or mutation cannot hide a difference.
  const ctxA = makeCtx(structuredClone(maze));
  const ctxB = makeCtx(structuredClone(maze));
  const runA = runSim(ctxA, playing(ctxA), structuredClone(ticks));
  const runB = runSim(ctxB, playing(ctxB), structuredClone(ticks));
  expect(runA.states).toHaveLength(ticks.length);
  for (let i = 0; i < ticks.length; i++) {
    expect(runB.states[i], `Game_State after Tick ${i + 1}`).toEqual(runA.states[i]);
    expect(runB.effects[i], `Effects of Tick ${i + 1}`).toEqual(runA.effects[i]);
  }
}

describe("monster-agents: four-monster determinism", () => {
  it("same Maze, seed and Input_Events give equal Game_States after every Tick (synthetic Mazes)", () => {
    fc.assert(
      fc.property(syntheticMazeArb, simEventsArb(800), (maze, ticks) => checkSame(maze, ticks)),
      { ...propConfig("four-monster determinism"), numRuns: 30 },
    );
  }, 120000);

  it.skipIf(!gaslampAvailable)(gaslampName("same Game_States after every Tick on the Gaslamp Maze"), () => {
    fc.assert(
      fc.property(simEventsArb(800), (ticks) => checkSame(gaslampMaze!, ticks)),
      { ...propConfig("four-monster determinism (Gaslamp)"), numRuns: 5 },
    );
  }, 120000);
});
