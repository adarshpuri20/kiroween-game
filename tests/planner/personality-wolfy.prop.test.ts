// Feature: monster-agents, Property 4: Scent tracker follows the trail
// **Validates: Requirements 2.1, 2.2, 2.3, 2.4**
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { buildMazeIndex } from "../../planner/maze-index";
import type { MonsterView, WorldSnapshot } from "../../planner/monster-types";
import { wolfyTarget } from "../../planner/personality-wolfy";
import { floydWarshall, referenceShortestLength } from "../support/oracles";
import { propConfig } from "../support/prop-config";
import { positionArb, syntheticMazeArb } from "../support/synthetic-maze";

const TRAIL_REACH = 8;

const scenarioArb = syntheticMazeArb.chain((maze) =>
  fc.record({
    maze: fc.constant(maze),
    self: positionArb(maze),
    woody: positionArb(maze),
    trail: fc.array(positionArb(maze), { maxLength: 8 }),
  }),
);

describe("Property 4: Scent tracker follows the trail", () => {
  it("targets the oldest trail entry farther than trailReach, else Woody", () => {
    fc.assert(
      fc.property(scenarioArb, ({ maze, self, woody, trail }) => {
        const index = buildMazeIndex(maze);
        const fw = floydWarshall(maze);
        const view: MonsterView = {
          name: "wolfy",
          pos: self,
          mode: "normal",
          charging: false,
          last: null,
          released: true,
        };
        const world: WorldSnapshot = {
          neighbourhoodId: maze.neighbourhoodId,
          seed: 1,
          beatIndex: 0,
          woody: { pos: woody, dir: 1, heading: { x: 0, y: 0 } },
          trail,
          monsters: [],
          params: {
            chargeRange: 120,
            chargeStopRange: 180,
            lookAhead: 60,
            trailReach: TRAIL_REACH,
            wanderEpochBeats: 6,
          },
        };
        const expected =
          trail.find((p) => referenceShortestLength(maze, self, p, fw) > TRAIL_REACH) ?? woody;
        const r = wolfyTarget(index, view, world);
        expect(r.ok).toBe(true);
        if (r.ok) {
          expect(r.value.target).toEqual(expected);
          expect(r.value.intentKind).toBe("following");
        }
      }),
      propConfig("Property 4"),
    );
  });
});
