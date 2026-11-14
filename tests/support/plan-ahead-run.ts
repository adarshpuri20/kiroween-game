// Test helpers for the plan-ahead Coordinator: a fake MCP client in several modes, a fake clock,
// and a runner that drives `step` with the Coordinator's plans.
import { createCoordinator, type Coordinator } from "../../game/agents/coordinator";
import type { McpClient, PlanMoveInput } from "../../game/agents/mcp-client";
import type { Source } from "../../game/agents/beat-plans";
import type { InputEvent } from "../../game/sim/events";
import type { GameState, SimContext } from "../../game/sim/state";
import { step } from "../../game/sim/step";
import { PERSONALITY_OF, type MonsterPlan } from "../../planner/monster-types";
import { planMonster } from "../../planner/plan-monster";

/** correct: the real plan in time. none: always null. slow: the real plan, after the deadline.
 *  wrong: an in-time plan that differs from the local one. */
export type ClientMode = "correct" | "none" | "slow" | "wrong";

export type FakeClock = { t: number; now: () => number };

export function fakeClock(): FakeClock {
  const clock = { t: 0, now: () => clock.t };
  return clock;
}

export type FakeClient = McpClient & { requests: PlanMoveInput[] };

export function fakeClient(mode: ClientMode, ctx: SimContext, clock: FakeClock): FakeClient {
  const requests: PlanMoveInput[] = [];
  return {
    requests,
    planMove(input, deadlineMs): Promise<MonsterPlan | null> {
      requests.push(input);
      if (mode === "none") return Promise.resolve(null);
      const r = planMonster(PERSONALITY_OF[input.monster], ctx.index, input.self, input.snapshot);
      if (!r.ok) return Promise.resolve(null);
      if (mode === "slow") clock.t += deadlineMs + 50;
      if (mode === "wrong") return Promise.resolve({ ...r.value, intent: `${r.value.intent}!` });
      return Promise.resolve(r.value);
    },
  };
}

async function flush(): Promise<void> {
  for (let i = 0; i < 6; i++) await Promise.resolve();
}

export type PlanAheadRun = {
  states: GameState[];
  sources: (readonly (Source | null)[])[];
  coordinator: Coordinator;
};

/** Steps `ticks` Ticks, calling the Coordinator before each `step` and letting responses settle. */
export async function runWithCoordinator(
  ctx: SimContext,
  initial: GameState,
  coordinator: Coordinator,
  events: readonly (readonly InputEvent[])[],
): Promise<PlanAheadRun> {
  const states: GameState[] = [];
  const sources: (readonly (Source | null)[])[] = [];
  let state = initial;
  for (const ev of events) {
    const plans = coordinator.onTick(state);
    state = step(state, ctx, ev, plans).state;
    states.push(state);
    sources.push(coordinator.lastSources());
    await flush();
  }
  return { states, sources, coordinator };
}

export function makeCoordinator(
  ctx: SimContext,
  client: McpClient | null,
  clock: FakeClock,
  isDev: boolean,
  warn: (line: string) => void,
): Coordinator {
  return createCoordinator({ ctx, client, now: clock.now, isDev, warn });
}
