// monster-agents, Property 18: Plans that do not start at the monster are replaced
// **Validates: Requirements 11.10, 11.11**
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG } from "../../../game/config";
import { applyBeatPlans } from "../../../game/sim/apply-plans";
import { buildSnapshot, monsterView } from "../../../game/sim/snapshot";
import { createRound, type SimContext } from "../../../game/sim/state";
import { buildMazeIndex } from "../../../planner/maze-index";
import { MONSTER_ORDER, PERSONALITY_OF, type MonsterPlan } from "../../../planner/monster-types";
import { planMonster } from "../../../planner/plan-monster";
import { propConfig } from "../../support/prop-config";
import { positionArb, syntheticMazeArb } from "../../support/synthetic-maze";

const scenarioArb = syntheticMazeArb.chain((maze) =>
  fc.record({
    maze: fc.constant(maze),
    woody: positionArb(maze),
    monsterPos: positionArb(maze),
    otherPos: positionArb(maze),
    which: fc.integer({ min: 0, max: 3 }),
    wrongMode: fc.boolean(),
  }),
);

describe("Property 18: Plans that do not start at the monster are replaced", () => {
  it("a plan from elsewhere or in another mode is replaced by the planMonster plan; no plan means no move", () => {
    fc.assert(
      fc.property(scenarioArb, (s) => {
        const ctx: SimContext = { maze: s.maze, index: buildMazeIndex(s.maze), config: DEFAULT_CONFIG };
        const round = createRound(ctx, 0);
        const name = MONSTER_ORDER[s.which]!;
        const monsters = round.monsters.map((m, i) =>
          i === s.which ? { ...m, released: true, pos: s.monsterPos } : m,
        );
        const state = { ...round, screen: "playing" as const, woody: { ...round.woody, pos: s.woody }, monsters };
        const world = buildSnapshot(state, ctx);
        const self = monsterView(monsters[s.which]!);
        const expected = planMonster(PERSONALITY_OF[name], ctx.index, self, world);

        // A plan made for another start, or for the other mode.
        const foreignSelf = s.wrongMode
          ? { ...self, mode: "frightened" as const }
          : { ...self, pos: s.otherPos };
        const foreign = planMonster(PERSONALITY_OF[name], ctx.index, foreignSelf, world);
        if (!expected.ok || !foreign.ok) return;
        const startsHere = JSON.stringify(s.otherPos) === JSON.stringify(s.monsterPos);
        if (!s.wrongMode && startsHere) return;

        const plans: (MonsterPlan | null)[] = [null, null, null, null];
        plans[s.which] = foreign.value;
        const out = applyBeatPlans(state, ctx, { beatIndex: 0, resetEpoch: 0, plans });
        expect(out.monsters[s.which]!.plan).toEqual(expected.value.plan.steps);
        expect(out.monsters[s.which]!.pos).toEqual(s.monsterPos);

        const none = applyBeatPlans(state, ctx, { beatIndex: 0, resetEpoch: 0, plans: [null, null, null, null] });
        expect(none.monsters[s.which]!.plan).toEqual([]);
        expect(none.monsters[s.which]!.pos).toEqual(s.monsterPos);
      }),
      propConfig("Property 18: Plans that do not start at the monster are replaced"),
    );
  });
});
