// Feature: game-loop, Property 14: Wolfy moves continuously and holds when it should
// **Validates: Requirements 9.3, 9.5, 9.6, 9.10, 9.11, 12.4**
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG, frightenedSpeed, stepMetres, ticks, wolfySpeed } from "../../../game/config";
import { advanceWolfy, isFrightened, isWolfyHeld } from "../../../game/sim/wolfy";
import { createRound, type SimContext, type Timers, type WolfyState } from "../../../game/sim/state";
import { buildMazeIndex, pathLength } from "../../../planner/index";
import { propConfig } from "../../support/prop-config";
import { positionArb, syntheticMazeArb } from "../../support/synthetic-maze";

const TICKS = 160;
const EPS = 1e-3; // pathLength rounds to whole millimetres

const scenarioArb = syntheticMazeArb.chain((maze) =>
  fc.record({
    maze: fc.constant(maze),
    woodyPositions: fc.array(positionArb(maze), { minLength: 3, maxLength: 3 }),
    woodySpeed: fc.integer({ min: 20, max: 80 }),
    grace: fc.integer({ min: 0, max: 5 }),
    denWait: fc.integer({ min: 0, max: 5 }),
    frightened: fc.integer({ min: 0, max: 40 }),
  }),
);

/** Mirrors the timer update that step.ts applies after Wolfy moves (design "One Tick", item e). */
function tickTimers(t: Timers): Timers {
  const dec = (v: number): number => Math.max(0, v - 1);
  const denWait = dec(t.denWait);
  const frightened = dec(t.frightened);
  const releasedFromDen = t.denWait > 0 && denWait === 0;
  const frightenedEnded = t.frightened > 0 && frightened === 0;
  return {
    ...t,
    grace: dec(t.grace),
    denWait,
    frightened,
    replan: releasedFromDen || frightenedEnded ? 0 : dec(t.replan),
  };
}

describe("Property 14: Wolfy moves continuously and holds when it should", () => {
  it("moves at most one step per Tick, holds at the Den, and holds at the end of a normal-mode plan", () => {
    fc.assert(
      fc.property(scenarioArb, (s) => {
        const config = { ...DEFAULT_CONFIG, woodySpeed: s.woodySpeed };
        const index = buildMazeIndex(s.maze);
        const ctx: SimContext = { maze: s.maze, index, config };
        const round = createRound(ctx, 0);
        let wolfy: WolfyState = round.wolfy;
        const den = wolfy.pos;
        let timers: Timers = {
          ...round.timers,
          grace: s.grace,
          denWait: s.denWait,
          frightened: s.frightened,
          replan: 0,
        };

        for (let t = 0; t < TICKS; t++) {
          const woody = s.woodyPositions[Math.floor(t / 55) % s.woodyPositions.length]!;
          const held = isWolfyHeld(timers);
          const frightened = isFrightened(timers);
          const before = wolfy;
          const timersBefore = timers;
          const out = advanceWolfy(wolfy, woody, timers, ctx);

          if (held) {
            // 9.10, 9.11, 12.4: stays at the Den; nothing changes.
            expect(out.wolfy).toEqual(before);
            expect(out.wolfy.pos).toEqual(den);
            expect(out.timers).toEqual(timersBefore);
          } else {
            const speed = frightened ? frightenedSpeed(config) : wolfySpeed(config);
            const step = stepMetres(config, speed);
            // 9.3: shortest path between old and new Position never exceeds the distance moved, which is at most one step.
            const moved = pathLength(index, before.pos, out.wolfy.pos);
            expect(moved.ok).toBe(true);
            if (moved.ok) expect(moved.value).toBeLessThanOrEqual(step + EPS);

            // 9.5: a replan on the beat resets the timer to the Replan_Interval; otherwise timers are untouched.
            if (timersBefore.replan === 0) {
              expect(out.timers.replan).toBe(ticks(config, config.seconds.replan));
            } else {
              expect(out.timers).toEqual(timersBefore);
            }

            // 9.6: in normal mode with an ended plan and no replan due, Wolfy holds its Position.
            if (!frightened && timersBefore.replan > 0 && before.plan.length === 0) {
              expect(out.wolfy).toEqual(before);
            }
          }
          wolfy = out.wolfy;
          timers = tickTimers(out.timers);
        }
      }),
      propConfig("Property 14: Wolfy moves continuously and holds when it should"),
    );
  });
});
