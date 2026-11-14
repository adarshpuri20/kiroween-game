// Pure helpers for plan-ahead: predict where monsters will be at the next Beat, and decide
// whether a server plan may replace the local plan. No planner call, no network, no clock.
import type { MonsterPlan, MonsterView } from "../../planner/monster-types";
import { monsterPlansEqual } from "../../planner/plan-equal";
import { stepMetres } from "../config";
import { applyBeatPlans, type BeatPlans } from "../sim/apply-plans";
import { monsterSpeed, moveAlongPlan } from "../sim/monsters";
import { monsterView } from "../sim/snapshot";
import type { GameState, SimContext } from "../sim/state";

/** Where one applied plan came from. */
export type Source = "server" | "local";

/** Ticks in one Beat (1 s at 60 Ticks per second). */
export const TICKS_PER_BEAT = 60;

/**
 * Predicted Position and last Traversal of each released monster after one Beat. Applies the
 * current `beatPlans` (when given) to a copy, then calls `moveAlongPlan` once per Tick for 60
 * Ticks, exactly as the Simulation does for an uninterrupted monster. Never mutates `state`.
 */
export function predictStarts(
  state: GameState,
  ctx: SimContext,
  beatPlans?: BeatPlans,
): readonly MonsterView[] {
  const applied = applyBeatPlans(state, ctx, beatPlans);
  return applied.monsters
    .filter((m) => m.released)
    .map((m) => {
      const metres = stepMetres(ctx.config, monsterSpeed(ctx.config, m.name, m.mode, m.charging));
      let moved = m;
      for (let tick = 0; tick < TICKS_PER_BEAT; tick++) moved = moveAlongPlan(moved, metres);
      return monsterView(moved);
    });
}

/**
 * Returns the server plan (source "server") only when a result exists, it arrived by the
 * deadline and it strictly equals the local plan. Otherwise returns the local plan (source
 * "local"). `mismatch` is true when an in-time server result differs from the local plan.
 */
export function chooseSource(
  local: MonsterPlan,
  server: { plan: MonsterPlan; arrivedMs: number } | null,
  deadlineMs: number,
): { plan: MonsterPlan; source: Source; mismatch: boolean } {
  if (server === null || server.arrivedMs > deadlineMs) return { plan: local, source: "local", mismatch: false };
  if (monsterPlansEqual(local, server.plan)) return { plan: server.plan, source: "server", mismatch: false };
  return { plan: local, source: "local", mismatch: true };
}
