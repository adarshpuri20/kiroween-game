// Feature: game-loop, Property 16: Planner plans are valid chains
// **Validates: Requirements 10.4, 10.5, 10.6, 10.10, 10.11, 18.10, 18.13**

import fc from "fast-check";
import { describe, it } from "vitest";
import { buildMazeIndex } from "../../planner/maze-index";
import { planRoute } from "../../planner/plan-route";
import type { Plan, Position, Traversal } from "../../planner/types";
import type { Maze } from "../../maze/types";
import { propConfig } from "../support/prop-config";
import { positionPairArb, syntheticMazeArb } from "../support/synthetic-maze";

const EPS = 0.001;

/** Junction at the given distance of a Corridor: `from` at 0, `to` at length, else null. */
function endJunction(maze: Maze, corridorId: string, distance: number): number | null {
  const c = maze.corridors.find((x) => x.id === corridorId);
  if (!c) return null;
  if (Math.abs(distance) <= 1e-9) return c.from;
  if (Math.abs(distance - c.length) <= 1e-9) return c.to;
  return null;
}

function samePosition(a: Position, b: Position): boolean {
  if (a.kind === "junction" || b.kind === "junction") {
    return a.kind === "junction" && b.kind === "junction" && a.junctionId === b.junctionId;
  }
  return a.corridorId === b.corridorId && Math.abs(a.distance - b.distance) < 0.0005;
}

/** Returns a failure message, or null if the plan is a valid chain for start and target. */
function check(maze: Maze, start: Position, target: Position, plan: Plan): string | null {
  const steps: readonly Traversal[] = plan.steps;
  if (samePosition(start, target)) {
    return steps.length === 0 && plan.length === 0 ? null : "equal start and target must give no steps and length 0";
  }
  if (steps.length === 0) return "different start and target gave an empty plan";

  let sum = 0;
  for (const [i, s] of steps.entries()) {
    const c = maze.corridors.find((x) => x.id === s.corridorId);
    if (!c) return `step ${i}: unknown corridor ${s.corridorId}`;
    for (const d of [s.fromDistance, s.toDistance]) {
      if (d < -1e-9 || d > c.length + 1e-9) return `step ${i}: distance ${d} outside corridor`;
    }
    if (s.fromJunction !== null && endJunction(maze, s.corridorId, s.fromDistance) !== s.fromJunction) {
      return `step ${i}: fromJunction ${s.fromJunction} does not match fromDistance`;
    }
    if (s.toJunction !== null && endJunction(maze, s.corridorId, s.toDistance) !== s.toJunction) {
      return `step ${i}: toJunction ${s.toJunction} does not match toDistance`;
    }
    if (i > 0) {
      const prev = steps[i - 1]!;
      if (prev.toJunction === null || prev.toJunction !== s.fromJunction) {
        return `step ${i}: does not start at the Junction where step ${i - 1} ended`;
      }
    }
    sum += Math.abs(s.toDistance - s.fromDistance);
  }

  const first = steps[0]!;
  if (start.kind === "junction") {
    if (first.fromJunction !== start.junctionId) return "first step does not start at the start Junction";
  } else if (
    first.corridorId !== start.corridorId ||
    first.fromJunction !== null ||
    Math.abs(first.fromDistance - start.distance) > 1e-9
  ) {
    return "first step does not start at the start Position";
  }

  const last = steps[steps.length - 1]!;
  if (target.kind === "junction") {
    if (last.toJunction !== target.junctionId) return "last step does not end at the target Junction";
  } else if (
    last.corridorId !== target.corridorId ||
    last.toJunction !== null ||
    Math.abs(last.toDistance - target.distance) > 1e-9
  ) {
    return "last step does not end at the target Position";
  }

  if (Math.abs(plan.length - sum) > EPS) return `length ${plan.length} differs from step sum ${sum}`;
  return null;
}

describe("Property 16: Planner plans are valid chains", () => {
  it("every plan is a valid chain from start to target", () => {
    fc.assert(
      fc.property(
        syntheticMazeArb.chain((maze) => positionPairArb(maze).map((pair) => ({ maze, pair }))),
        ({ maze, pair }) => {
          const [start, target] = pair;
          const result = planRoute(buildMazeIndex(maze), start, target);
          if (!result.ok) throw new Error(`planRoute failed: ${JSON.stringify(result.error)}`);
          const problem = check(maze, start, target, result.value);
          if (problem !== null) throw new Error(problem);
        },
      ),
      propConfig("Property 16: Planner plans are valid chains"),
    );
  });
});
