// Beat plans as data: accept a plan only when it still fits the monster, otherwise plan locally.
// Pure; never mutates its inputs; never throws. The Simulation does no network call.
import { MONSTER_ORDER, PERSONALITY_OF, type MonsterPlan, type WorldSnapshot } from "../../planner/monster-types";
import { planMonster } from "../../planner/plan-monster";
import type { Position } from "../../planner/types";
import type { MonsterState } from "./monster-state";
import { buildSnapshot, monsterView } from "./snapshot";
import type { GameState, SimContext } from "./state";

/** Plans chosen during the previous Beat, one slot per monster in MONSTER_ORDER (null: none). */
export type BeatPlans = {
  beatIndex: number;
  resetEpoch: number;
  plans: readonly (MonsterPlan | null)[];
};

const EPS = 1e-6;

/** Key of a plan's destination, used to detect a Plan_Change. */
export function destKeyOf(destination: Position): string {
  return destination.kind === "junction"
    ? `j${destination.junctionId}`
    : `c${destination.corridorId}@${destination.distance}`;
}

function samePosition(a: Position, b: Position): boolean {
  if (a.kind === "junction") return b.kind === "junction" && a.junctionId === b.junctionId;
  return b.kind === "corridor" && a.corridorId === b.corridorId && Math.abs(a.distance - b.distance) <= EPS;
}

/** True when every step id is a known corridor or a known portal link of this Maze. */
function knownSteps(mp: MonsterPlan, ctx: SimContext): boolean {
  return mp.plan.steps.every((s) => ctx.index.corridors.has(s.corridorId) || ctx.index.portals.has(s.corridorId));
}

/** True when the plan's first step begins at the monster's Position and its mode matches. */
function fitsMonster(monster: MonsterState, mp: MonsterPlan): boolean {
  if (mp.mode !== monster.mode) return false;
  const first = mp.plan.steps[0];
  if (first === undefined) return samePosition(mp.destination, monster.pos);
  if (monster.pos.kind === "junction") return first.fromJunction === monster.pos.junctionId;
  return (
    first.fromJunction === null &&
    first.corridorId === monster.pos.corridorId &&
    Math.abs(first.fromDistance - monster.pos.distance) <= EPS
  );
}

/** Installs a plan. Intent and `intentSeq` change only when the destination changes (Plan_Change). */
function installPlan(monster: MonsterState, mp: MonsterPlan): MonsterState {
  const key = destKeyOf(mp.destination);
  const changed = key !== monster.destKey;
  return {
    ...monster,
    plan: mp.plan.steps,
    charging: mp.charging,
    destKey: key,
    intent: changed ? mp.intent : monster.intent,
    intentSeq: changed ? monster.intentSeq + 1 : monster.intentSeq,
  };
}

/**
 * The off-beat Local_Plan: the monster plans from its own Position through `planMonster`.
 * On a PlannerError the monster gets an empty plan and stays where it is.
 */
export function planOffBeat(monster: MonsterState, world: WorldSnapshot, ctx: SimContext): MonsterState {
  const self = world.monsters.find((m) => m.name === monster.name) ?? monsterView(monster);
  const r = planMonster(PERSONALITY_OF[monster.name], ctx.index, { ...self, pos: monster.pos }, world);
  return r.ok ? installPlan(monster, r.value) : { ...monster, plan: [] };
}

/**
 * Applies the Beat's plans. Without `beatPlans` nothing changes. With plans from another Beat
 * or another reset, every released monster plans off-beat. Otherwise a released monster with
 * a plan takes it only if it starts at the monster's Position in the same mode, else it plans
 * off-beat; a monster with no plan keeps what it has (it stays put when it has none).
 */
export function applyBeatPlans(state: GameState, ctx: SimContext, beatPlans: BeatPlans | undefined): GameState {
  if (beatPlans === undefined) return state;
  const current = beatPlans.beatIndex === state.beat.index && beatPlans.resetEpoch === state.resetEpoch;
  const world = buildSnapshot(state, ctx);
  const monsters = state.monsters.map((m) => {
    if (!m.released) return m;
    if (!current) return planOffBeat(m, world, ctx);
    const mp = beatPlans.plans[MONSTER_ORDER.indexOf(m.name)] ?? null;
    if (mp === null) return m;
    return fitsMonster(m, mp) && knownSteps(mp, ctx) ? installPlan(m, mp) : planOffBeat(m, world, ctx);
  });
  return { ...state, monsters };
}
