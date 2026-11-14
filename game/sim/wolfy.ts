// Wolfy for one Tick: replan on the beat, move along the plan, held states.
// This module only calls the planner; it has no pathfinding of its own.
// Pure; never mutates its inputs.
import type { MazeIndex } from "../../planner/maze-index";
import { planFlee, planRoute } from "../../planner/index";
import type { Position, Traversal } from "../../planner/types";
import { frightenedSpeed, stepMetres, ticks, wolfySpeed } from "../config";
import type { SimContext, Timers, WolfyState } from "./state";

export type WolfyAdvance = {
  wolfy: WolfyState;
  timers: Timers; // `replan` is reset to the Replan_Interval when Wolfy replanned
};

/** Hard stop for the movement loop; each pass consumes a whole step of 8 m or more. */
const MAX_PASSES = 10000;

/** True while Wolfy must stay at the Den (Grace_Period or Den_Wait). */
export function isWolfyHeld(timers: Timers): boolean {
  return timers.grace > 0 || timers.denWait > 0;
}

/** True while Wolfy is in Frightened_Mode. */
export function isFrightened(timers: Timers): boolean {
  return timers.frightened > 0;
}

function distanceOn(pos: Position, step: Traversal): number {
  return pos.kind === "corridor" && pos.corridorId === step.corridorId ? pos.distance : step.fromDistance;
}

function endPosition(step: Traversal): Position {
  return step.toJunction !== null
    ? { kind: "junction", junctionId: step.toJunction }
    : { kind: "corridor", corridorId: step.corridorId, distance: step.toDistance };
}

type Planned = { steps: readonly Traversal[] } | null; // null on a PlannerError

function plan(index: MazeIndex, wolfy: WolfyState, woody: Position, frightened: boolean): Planned {
  const r = frightened ? planFlee(index, wolfy.pos, woody, wolfy.last) : planRoute(index, wolfy.pos, woody);
  return r.ok ? { steps: r.value.steps } : null;
}

export function advanceWolfy(wolfy: WolfyState, woodyPos: Position, timers: Timers, ctx: SimContext): WolfyAdvance {
  if (isWolfyHeld(timers)) return { wolfy, timers };

  const { index, config } = ctx;
  const frightened = isFrightened(timers);
  let outTimers = timers;
  let state = wolfy;

  if (timers.replan === 0) {
    outTimers = { ...timers, replan: ticks(config, config.seconds.replan) };
    const planned = plan(index, state, woodyPos, frightened);
    if (planned === null) return { wolfy: { ...state, plan: [] }, timers: outTimers };
    state = { ...state, plan: planned.steps };
  }

  let left = stepMetres(config, frightened ? frightenedSpeed(config) : wolfySpeed(config));

  for (let pass = 0; pass < MAX_PASSES && left > 0; pass++) {
    const step = state.plan[0];
    if (step === undefined) {
      if (!frightened) break; // hold at the end of the plan until the next replan
      const planned = plan(index, state, woodyPos, true); // flee again at once
      if (planned === null) return { wolfy: { ...state, plan: [] }, timers: outTimers };
      if (planned.steps.length === 0) break;
      state = { ...state, plan: planned.steps };
      continue;
    }
    const from = distanceOn(state.pos, step);
    const remaining = Math.abs(step.toDistance - from);
    if (left < remaining) {
      const sign = step.toDistance > from ? 1 : -1;
      state = { ...state, pos: { kind: "corridor", corridorId: step.corridorId, distance: from + sign * left } };
      left = 0;
      break;
    }
    left -= remaining;
    state = { pos: endPosition(step), plan: state.plan.slice(1), last: step };
  }

  return { wolfy: state, timers: outTimers };
}
