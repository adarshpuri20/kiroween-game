// monster-agents, Property 17: Monsters stay on the Maze and move at their speed
// **Validates: Requirements 1.9, 4.4, 5.4, 9.8, 10.13**
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG, stepMetres, ticks } from "../../../game/config";
import { advanceMonster, monsterSpeed } from "../../../game/sim/monsters";
import { createRound, type SimContext } from "../../../game/sim/state";
import { MONSTER_ORDER } from "../../../planner/monster-types";
import { buildMazeIndex, pathLength } from "../../../planner/index";
import { worldAt } from "../../support/monsters";
import { propConfig } from "../../support/prop-config";
import { positionArb, syntheticMazeArb } from "../../support/synthetic-maze";

const TICKS = 160;
const EPS = 1e-3; // pathLength rounds to whole millimetres

const scenarioArb = syntheticMazeArb.chain((maze) =>
  fc.record({
    maze: fc.constant(maze),
    woodyPositions: fc.array(positionArb(maze), { minLength: 3, maxLength: 3 }),
    frightenedFrom: fc.integer({ min: 0, max: 80 }),
    frightenedTicks: fc.integer({ min: 0, max: 60 }),
  }),
);

describe("Property 17: Monsters stay on the Maze and move at their speed", () => {
  it("every monster moves at most one Tick of its speed and holds a normal plan end", () => {
    fc.assert(
      fc.property(scenarioArb, (s) => {
        const config = DEFAULT_CONFIG;
        const index = buildMazeIndex(s.maze);
        const ctx: SimContext = { maze: s.maze, index, config };
        const round = createRound(ctx, 0);
        let monsters = round.monsters.map((m) => ({ ...m, released: true }));
        const beat = ticks(config, 1);

        for (let t = 0; t < TICKS; t++) {
          const woody = s.woodyPositions[Math.floor(t / 55) % s.woodyPositions.length]!;
          const frightened = t >= s.frightenedFrom && t < s.frightenedFrom + s.frightenedTicks;
          const due = t % beat === 0 || t === s.frightenedFrom || t === s.frightenedFrom + s.frightenedTicks;
          const before = monsters.map((m) => ({ ...m, mode: frightened ? ("frightened" as const) : ("normal" as const) }));
          const world = worldAt(woody, config, before);
          monsters = before.map((m) => {
            const out = advanceMonster(m, world, due, ctx);
            const limit = stepMetres(config, monsterSpeed(config, m.name, m.mode, out.charging && m.mode === "normal"));
            const moved = pathLength(index, m.pos, out.pos);
            expect(moved.ok).toBe(true);
            if (moved.ok) expect(moved.value).toBeLessThanOrEqual(limit + EPS);
            if (!frightened && !due && m.plan.length === 0) expect(out).toEqual(m);
            return out;
          });
          expect(monsters.map((m) => m.name)).toEqual([...MONSTER_ORDER]);
        }
      }),
      propConfig("Property 17: Monsters stay on the Maze and move at their speed"),
    );
  });
});
