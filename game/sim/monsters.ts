// Per-monster movement for one Tick: speed by name and mode, move along the plan.
// All planning goes through `planMonster`; this module has no pathfinding of its own.
// Pure; never mutates its inputs.
import type { MonsterName, WorldSnapshot } from "../../planner/monster-types";
import { PERSONALITY_OF } from "../../planner/monster-types";
import { planMonster } from "../../planner/plan-monster";
import { PORTAL_ID_PREFIX, type Position, type Traversal } from "../../planner/types";
import { frightenedSpeed, stepMetres, wolfySpeed, type GameConfig } from "../config";
import type { MonsterState } from "./monster-state";
import { monsterView } from "./snapshot";
import type { SimContext } from "./state";

/** Hard stop for the movement loop; each pass consumes a whole step of 8 m or more. */
const MAX_PASSES = 10000;

/** Speed in metres per second: frightened 25, Mummie 36, Franky charging 49.5, otherwise 45. */
export function monsterSpeed(
  config: GameConfig,
  name: MonsterName,
  mode: "normal" | "frightened",
  charging: boolean,
): number {
  if (mode === "frightened") return frightenedSpeed(config);
  const normal = wolfySpeed(config);
  if (name === "mummie") return normal * config.mummieSpeedRatio;
  if (name === "franky" && charging) return normal * config.chargeBoost;
  return normal;
}

function distanceOn(pos: Position, step: Traversal): number {
  return pos.kind === "corridor" && pos.corridorId === step.corridorId ? pos.distance : step.fromDistance;
}

function endPosition(step: Traversal): Position {
  return step.toJunction !== null
    ? { kind: "junction", junctionId: step.toJunction }
    : { kind: "corridor", corridorId: step.corridorId, distance: step.toDistance };
}

/** Moves along the plan for `metres`; returns the new state and the unused budget. */
function moveSteps(monster: MonsterState, metres: number): { state: MonsterState; left: number } {
  let state = monster;
  let left = metres;
  for (let pass = 0; pass < MAX_PASSES && left > 0; pass++) {
    const step = state.plan[0];
    if (step === undefined) break;
    if (step.corridorId.startsWith(PORTAL_ID_PREFIX)) {
      // Wrap: consumed whole at no cost; the monster lands on the partner junction, never on a corridor Position.
      if (step.toJunction === null) break;
      state = { ...state, pos: { kind: "junction", junctionId: step.toJunction }, plan: state.plan.slice(1), last: step };
      continue;
    }
    const from = distanceOn(state.pos, step);
    const remaining = Math.abs(step.toDistance - from);
    if (left < remaining) {
      const sign = step.toDistance > from ? 1 : -1;
      state = { ...state, pos: { kind: "corridor", corridorId: step.corridorId, distance: from + sign * left } };
      return { state, left: 0 };
    }
    left -= remaining;
    state = { ...state, pos: endPosition(step), plan: state.plan.slice(1), last: step };
  }
  return { state, left };
}

/** Moves along the existing plan by `metres` and holds at its end. No planning. */
export function moveAlongPlan(monster: MonsterState, metres: number): MonsterState {
  return moveSteps(monster, metres).state;
}

/** Plans a new route or flee step for the monster from its own Position, or null on a PlannerError. */
function replanned(monster: MonsterState, world: WorldSnapshot, ctx: SimContext): MonsterState | null {
  const r = planMonster(PERSONALITY_OF[monster.name], ctx.index, monsterView(monster), world);
  if (!r.ok) return null;
  return { ...monster, plan: r.value.plan.steps, charging: r.value.charging };
}

/**
 * Moves one released monster for one Tick. `replan` is true on a Beat start and after a mode
 * change or release (the stopgap until beat plans arrive as data); the monster then asks the
 * planner for a new plan first. A frightened monster whose plan runs out flees again at once.
 */
export function advanceMonster(
  monster: MonsterState,
  world: WorldSnapshot,
  replan: boolean,
  ctx: SimContext,
): MonsterState {
  let state = monster;
  if (replan) {
    const next = replanned(state, world, ctx);
    if (next === null) return { ...state, plan: [] };
    state = next;
  }

  const frightened = state.mode === "frightened";
  let left = stepMetres(ctx.config, monsterSpeed(ctx.config, state.name, state.mode, state.charging));
  for (let pass = 0; pass < MAX_PASSES && left > 0; pass++) {
    const moved = moveSteps(state, left);
    state = moved.state;
    left = moved.left;
    if (left <= 0 || !frightened) break; // a normal monster holds at the end of its plan
    const next = replanned(state, world, ctx);
    if (next === null) return { ...state, plan: [] };
    if (next.plan.length === 0) break;
    state = next;
  }
  return state;
}
