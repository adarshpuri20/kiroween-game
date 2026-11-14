// Feature: monster-agents, Property 5: Interceptor aims at Woody's next Junction
// **Validates: Requirements 3.1, 3.2, 3.3, 3.4**
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { buildMazeIndex } from "../../planner/maze-index";
import type { MonsterView, WorldSnapshot } from "../../planner/monster-types";
import { dracTarget } from "../../planner/personality-drac";
import { positionArb, syntheticMazeArb } from "../support/synthetic-maze";
import { propConfig } from "../support/prop-config";

const LOOK_AHEAD = 60;

describe("Property 5: Interceptor aims at Woody's next Junction", () => {
  it("targets J1 within lookAhead, else the Position lookAhead metres ahead, else Woody on zero Heading", () => {
    const scenario = syntheticMazeArb.chain((maze) =>
      fc.tuple(
        fc.constant(maze),
        positionArb(maze),
        fc.constantFrom<1 | -1>(1, -1),
        fc.boolean(),
      ),
    );
    fc.assert(
      fc.property(scenario, ([maze, pos, dir, moving]) => {
        const index = buildMazeIndex(maze);
        const self: MonsterView = {
          name: "drac",
          pos: { kind: "junction", junctionId: maze.den },
          mode: "normal",
          charging: false,
          last: null,
          released: true,
        };
        const world: WorldSnapshot = {
          neighbourhoodId: maze.neighbourhoodId,
          seed: 1,
          beatIndex: 0,
          woody: { pos, dir, heading: moving ? { x: 1, y: 0 } : { x: 0, y: 0 } },
          trail: [],
          monsters: [self],
          params: { chargeRange: 120, chargeStopRange: 180, lookAhead: LOOK_AHEAD, trailReach: 8, wanderEpochBeats: 6 },
        };
        const res = dracTarget(index, self, world);
        expect(res.ok).toBe(true);
        if (!res.ok) return;
        const r = res.value;
        expect(r.intentKind).toBe("cutting");
        if (!moving) {
          expect(r.target).toEqual(pos);
          return;
        }
        if (pos.kind === "junction") {
          expect(r.target).toEqual(pos);
          return;
        }
        const c = maze.corridors.find((k) => k.id === pos.corridorId)!;
        const j1 = dir === 1 ? c.to : c.from;
        const d1 = dir === 1 ? c.length - pos.distance : pos.distance;
        if (d1 <= LOOK_AHEAD) {
          expect(r.target).toEqual({ kind: "junction", junctionId: j1 });
        } else {
          expect(r.target.kind).toBe("corridor");
          if (r.target.kind !== "corridor") return;
          expect(r.target.corridorId).toBe(pos.corridorId);
          expect(r.target.distance).toBeCloseTo(pos.distance + dir * LOOK_AHEAD, 9);
        }
        expect(r.labelJunction).toBe(j1);
      }),
      propConfig("Property 5"),
    );
  });
});
