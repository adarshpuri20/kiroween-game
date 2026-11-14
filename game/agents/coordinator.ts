// Coordinator: the only stateful part of plan-ahead. At the start of each Beat k it computes the
// Local_Plans for Beat k+1 from predicted starts, asks the MCP server for the same plans, and
// stores the result. The plan the game applies is always the Local_Plan; the server plan only
// decides the source label, when it is in time and strictly equal. Plan_Source stays out of Game_State.
// No console call except the Dev_Build mismatch warning, passed in as `warn`.
import type { LabelLookup, MonsterPlan, MonsterView, WorldSnapshot } from "../../planner/monster-types";
import { MONSTER_ORDER, PERSONALITY_OF } from "../../planner/monster-types";
import { planMonster } from "../../planner/plan-monster";
import type { BeatPlans } from "../sim/apply-plans";
import { buildSnapshot, monsterView } from "../sim/snapshot";
import type { GameState, SimContext } from "../sim/state";
import { chooseSource, predictStarts, type Source } from "./beat-plans";
import type { McpClient } from "./mcp-client";

export type Coordinator = {
  /** Call before step() on every Tick. Returns plans to apply on this Tick, or undefined. */
  onTick(state: GameState): BeatPlans | undefined;
  /** Source of each monster's applied plan in MONSTER_ORDER; null for a monster with no plan. */
  lastSources(): readonly (Source | null)[];
  /** Forgets pending plans, for a fresh round that restarts at Beat 0. */
  reset(): void;
  /** Drops pending plans; late responses are ignored from now on. */
  dispose(): void;
};

export type CoordinatorDeps = {
  ctx: SimContext;
  labels?: LabelLookup;
  /** null: no server configured, so no request is ever sent. */
  client: McpClient | null;
  /** Injected clock in ms; never reaches the Simulation. */
  now: () => number;
  /** True in a Dev_Build; the mismatch warning is written only then. */
  isDev: boolean;
  warn: (line: string) => void;
};

type Pending = {
  beatIndex: number;
  resetEpoch: number;
  plans: (MonsterPlan | null)[];
  sources: (Source | null)[];
};

const NO_SOURCES: readonly (Source | null)[] = MONSTER_ORDER.map(() => null);

export function createCoordinator(deps: CoordinatorDeps): Coordinator {
  const { ctx, client } = deps;
  const deadlineMs = ctx.config.planDeadlineMs;
  let pending: Pending | null = null;
  let applied: readonly (Source | null)[] = NO_SOURCES;
  let lastKey: string | null = null;
  let lastResult: BeatPlans | undefined;
  let disposed = false;

  function takeApplied(state: GameState): BeatPlans | undefined {
    const p = pending;
    pending = null;
    if (p === null || p.resetEpoch !== state.resetEpoch || p.beatIndex !== state.beat.index) {
      applied = NO_SOURCES;
      return undefined;
    }
    applied = p.sources.slice();
    return { beatIndex: p.beatIndex, resetEpoch: p.resetEpoch, plans: p.plans };
  }

  function request(entry: Pending, slot: number, self: MonsterView, local: MonsterPlan, snapshot: WorldSnapshot): void {
    if (client === null) return;
    const name = MONSTER_ORDER[slot];
    if (name === undefined) return;
    const start = deps.now();
    client
      .planMove({ monster: name, self, snapshot }, deadlineMs)
      .then((plan) => {
        if (disposed || pending !== entry || plan === null) return;
        const chosen = chooseSource(local, { plan, arrivedMs: deps.now() - start }, deadlineMs);
        entry.sources[slot] = chosen.source;
        if (chosen.mismatch && deps.isDev) deps.warn(`Plan mismatch: ${name} beat ${entry.beatIndex}`);
      })
      .catch(() => undefined);
  }

  function planNext(state: GameState, current: BeatPlans | undefined): void {
    const nextBeat = state.beat.index + 1;
    const predicted = new Map(predictStarts(state, ctx, current).map((v) => [v.name, v] as const));
    const snapshot: WorldSnapshot = {
      ...buildSnapshot(state, ctx),
      beatIndex: nextBeat,
      monsters: state.monsters.map((m) => predicted.get(m.name) ?? monsterView(m)),
    };
    const entry: Pending = {
      beatIndex: nextBeat,
      resetEpoch: state.resetEpoch,
      plans: MONSTER_ORDER.map(() => null),
      sources: MONSTER_ORDER.map(() => null),
    };
    pending = entry;
    MONSTER_ORDER.forEach((name, slot) => {
      const self = predicted.get(name);
      if (self === undefined) return;
      const r = planMonster(PERSONALITY_OF[name], ctx.index, self, snapshot, deps.labels);
      if (!r.ok) {
        entry.sources[slot] = "local";
        return;
      }
      entry.plans[slot] = r.value;
      entry.sources[slot] = "local";
      request(entry, slot, self, r.value, snapshot);
    });
  }

  return {
    onTick(state) {
      if (disposed || state.screen !== "playing" || state.beat.phase !== 0) return undefined;
      const key = `${state.resetEpoch}:${state.beat.index}`;
      if (key === lastKey) return lastResult;
      lastKey = key;
      const current = takeApplied(state);
      lastResult = current;
      planNext(state, current);
      return current;
    },
    lastSources: () => applied,
    reset() {
      pending = null;
      applied = NO_SOURCES;
      lastKey = null;
      lastResult = undefined;
    },
    dispose() {
      disposed = true;
      pending = null;
    },
  };
}
