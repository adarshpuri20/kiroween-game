// Feature: game-loop, Property 7: Determinism and purity of the Simulation
// **Validates: Requirements 3.5, 3.7, 3.9, 9.13, 18.12**
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { createRound } from "../../../game/sim/state";
import { propConfig } from "../../support/prop-config";
import { deepFreeze, makeCtx, runSim, simEventsArb } from "../../support/sim-run";
import { syntheticMazeArb } from "../../support/synthetic-maze";

describe("Property 7: Determinism and purity of the Simulation", () => {
  it("same maze, state and events give identical states and effects every Tick, and inputs stay unchanged", () => {
    fc.assert(
      fc.property(
        syntheticMazeArb,
        simEventsArb(),
        fc.integer({ min: 0, max: 100000 }),
        (maze, ticks, highScore) => {
          // Two independent copies of every input, so a shared mutation cannot hide.
          const ctxA = makeCtx(structuredClone(maze));
          const ctxB = makeCtx(structuredClone(maze));
          const initialA = createRound(ctxA, highScore);
          const initialB = createRound(ctxB, highScore);
          const ticksA = structuredClone(ticks);
          const ticksB = structuredClone(ticks);

          // Snapshots taken before anything is frozen or run.
          const mazeSnapshot = structuredClone(ctxA.maze);
          const initialSnapshot = structuredClone(initialA);
          const ticksSnapshot = structuredClone(ticks);

          // Frozen inputs: any in-place mutation throws a TypeError inside runSim.
          deepFreeze(ticksA);
          deepFreeze(ticksB);
          const runA = runSim(ctxA, initialA, ticksA);
          const runB = runSim(ctxB, initialB, ticksB);

          expect(runA.states).toEqual(runB.states);
          expect(runA.effects).toEqual(runB.effects);
          expect(runA.states).toHaveLength(ticks.length);

          // Inputs unchanged after the run.
          expect(ctxA.maze).toEqual(mazeSnapshot);
          expect(initialA).toEqual(initialSnapshot);
          expect(ticksA).toEqual(ticksSnapshot);
        },
      ),
      propConfig("Property 7: determinism and purity"),
    );
  });
});
