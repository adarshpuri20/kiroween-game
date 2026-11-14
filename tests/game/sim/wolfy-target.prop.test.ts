// Feature: game-loop, Property 19: Wolfy reaches a static target
// **Validates: Requirements 10.13, 18.11**
import fc from "fast-check";
import { describe, it, expect } from "vitest";
import { DEFAULT_CONFIG, stepMetres, ticks, wolfySpeed } from "../../../game/config";
import { advanceWolfy } from "../../../game/sim/wolfy";
import type { SimContext, Timers, WolfyState } from "../../../game/sim/state";
import { buildMazeIndex, planRoute } from "../../../planner/index";
import { canonical } from "../../../planner/maze-index";
import type { Position } from "../../../planner/types";
import { positionArb, syntheticMazeArb } from "../../support/synthetic-maze";
import { propConfig } from "../../support/prop-config";

const scenarioArb = syntheticMazeArb.chain((maze) =>
  fc.tuple(fc.constant(maze), positionArb(maze), positionArb(maze)),
);

function samePosition(a: Position, b: Position): boolean {
  if (a.kind === "junction" || b.kind === "junction") {
    return a.kind === b.kind && a.kind === "junction" && b.kind === "junction" && a.junctionId === b.junctionId;
  }
  return a.corridorId === b.corridorId && Math.abs(a.distance - b.distance) < 1e-9;
}

describe("Property 19: Wolfy reaches a static target", () => {
  it("arrives within ceil(planLength / stepMetres) + replanCount Ticks", () => {
    fc.assert(
      fc.property(scenarioArb, ([maze, start, target]) => {
        const index = buildMazeIndex(maze);
        const ctx: SimContext = { maze, index, config: DEFAULT_CONFIG };
        const step = stepMetres(DEFAULT_CONFIG, wolfySpeed(DEFAULT_CONFIG));
        const beat = ticks(DEFAULT_CONFIG, DEFAULT_CONFIG.seconds.replan);

        const route = planRoute(index, start, target);
        expect(route.ok).toBe(true);
        if (!route.ok) return;
        const planLength = route.value.length;
        const goal = canonical(index, target);

        let wolfy: WolfyState = { pos: start, plan: [], last: null };
        let timers: Timers = { countdown: 0, grace: 0, frightened: 0, denWait: 0, replan: 0, stageClear: 0 };

        const arrived = (): boolean => samePosition(canonical(index, wolfy.pos), goal);
        const minTicks = Math.ceil(planLength / step);
        const cap = minTicks * 2 + 2 * beat;

        let n = 0;
        let replanCount = 0;
        while (!arrived() && n < cap) {
          const wasDue = timers.replan === 0;
          const out = advanceWolfy(wolfy, target, timers, ctx);
          wolfy = out.wolfy;
          if (wasDue) replanCount++;
          timers = { ...out.timers, replan: Math.max(0, out.timers.replan - 1) }; // the Tick step's countdown
          n++;
        }

        expect(arrived()).toBe(true);
        expect(n).toBeLessThanOrEqual(minTicks + replanCount);
      }),
      propConfig("Wolfy reaches a static target"),
    );
  });
});
