// Feature: game-street-names-fix, task 3.3: labels are deterministic, and Game_State does not depend on
// the server when labels are wired (Requirements 3.4, 3.5).
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { createCoordinator, type Coordinator } from "../../game/agents/coordinator";
import type { McpClient } from "../../game/agents/mcp-client";
import { DEFAULT_CONFIG } from "../../game/config";
import { buildStageLabels } from "../../game/stage-labels";
import { createRound, type SimContext } from "../../game/sim/state";
import { gaslampAvailable } from "../support/gaslamp";
import { fakeClock, runWithCoordinator } from "../support/plan-ahead-run";
import { propConfig } from "../support/prop-config";
import { tickEventsArb } from "../support/sim-run";
import { namesFromDisk, serverPlan, setup } from "../support/street-names-setup";

const run = it.skipIf(!gaslampAvailable || setup === null);

type Mode = "correct" | "none" | "slow";

describe("street names: labels are deterministic", () => {
  run("the same names text and Maze give equal label maps", () => {
    const a = buildStageLabels(setup!.maze, namesFromDisk());
    const b = buildStageLabels(setup!.maze, namesFromDisk());
    expect([...a.entries()]).toEqual([...b.entries()]);
    expect(a.size).toBeGreaterThan(0);
  });

  run("property: two builds from the same text are equal", () => {
    fc.assert(
      fc.property(fc.constant(namesFromDisk()), (text) => {
        expect([...buildStageLabels(setup!.maze, text).entries()]).toEqual([...buildStageLabels(setup!.maze, text).entries()]);
      }),
      { ...propConfig("labels deterministic"), numRuns: 100 },
    );
  });
});

function makeRun(ctx: SimContext, mode: Mode): { coordinator: Coordinator } {
  const clock = fakeClock();
  const client: McpClient = {
    planMove(input, deadlineMs) {
      if (mode === "none") return Promise.resolve(null);
      const plan = serverPlan({ world: input.snapshot, name: input.monster });
      if (mode === "slow") clock.t += deadlineMs + 50;
      return Promise.resolve(plan);
    },
  };
  const coordinator = createCoordinator({
    ctx,
    labels: setup!.gameLabels,
    client,
    now: clock.now,
    isDev: true,
    warn: () => undefined,
  });
  return { coordinator };
}

describe("street names: Game_State with labels wired", () => {
  run("property: Game_States are equal after every Tick with the server on, off and slow", async () => {
    const ctx: SimContext = { maze: setup!.maze, index: setup!.index, config: DEFAULT_CONFIG };
    const base = createRound(ctx, 0);
    const initial = { ...base, screen: "playing" as const, timers: { ...base.timers, countdown: 0, grace: 0 } };
    await fc.assert(
      fc.asyncProperty(fc.array(tickEventsArb, { minLength: 1, maxLength: 120 }), async (events) => {
        const runs = [];
        for (const mode of ["correct", "none", "slow"] as const) {
          runs.push(await runWithCoordinator(ctx, initial, makeRun(ctx, mode).coordinator, events));
        }
        const [first, ...rest] = runs;
        for (const other of rest) expect(other.states).toEqual(first?.states);
      }),
      propConfig("game-street-names-fix: equal Game_States for server on, off and slow, labels wired"),
    );
  });
});
