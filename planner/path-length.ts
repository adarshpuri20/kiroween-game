// Path_Length between two Positions: the length of the shortest route.
import type { MazeIndex } from "./maze-index";
import { planRoute } from "./plan-route";
import type { PlannerError, Position, Result } from "./types";

/** Same value as `planRoute(...).length`, in metres rounded to millimetres. */
export function pathLength(index: MazeIndex, a: Position, b: Position): Result<number, PlannerError> {
  const plan = planRoute(index, a, b);
  if (!plan.ok) return plan;
  return { ok: true, value: plan.value.length };
}
