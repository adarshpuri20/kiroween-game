// Task 8.9: planFlee, Wolfy trail reach, Franky range, Drac and Mummie with portals. Validates: Requirements 27.5
import { describe, expect, it } from "vitest";
import { buildMazeIndex } from "../../planner/maze-index";
import { planFlee } from "../../planner/plan-flee";
import type { Position, Traversal } from "../../planner/types";
import { lineWithPortal } from "../support/portal-line-maze";
import { MAZES } from "../support/portal-walk-support";
import { lookAheadTarget } from "../../planner/woody-ahead";
import { planMummieTarget } from "../../planner/personality-mummie";
import type { MonsterView, WorldSnapshot } from "../../planner/monster-types";

const idx = buildMazeIndex(lineWithPortal(true));
const J = (junctionId: number): Position => ({ kind: "junction", junctionId });

describe("planFlee through portals", () => {
  it("flees through the portal when it leads farthest from the threat", () => {
    // Monster at 1, threat at 2. Options at 1: corridor A to 2 (0 m from the threat) or the portal to 4 (20 m: 2, 3, 4).
    const r = planFlee(idx, J(1), J(2), null);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.steps).toEqual([
      { corridorId: "portal:1-4", fromDistance: 0, toDistance: 1, fromJunction: 1, toJunction: 4 },
    ]);
    expect(r.value.length).toBe(1);
  });

  it("isArrival: does not flee straight back through the portal it just arrived by", () => {
    const last: Traversal = { corridorId: "portal:1-4", fromDistance: 0, toDistance: 1, fromJunction: 1, toJunction: 4 };
    // At 4 with the threat at 3: the options are corridor C (to 3, the threat) and the portal back to 1.
    // The arrival incidence (portal) is excluded, so the monster takes C even though it is worse.
    const r = planFlee(idx, J(4), J(3), last);
    expect(r.ok && r.value.steps[0]?.corridorId).toBe("C");
  });

  it("is deterministic", () => {
    expect(planFlee(idx, J(1), J(2), null)).toEqual(planFlee(idx, J(1), J(2), null));
  });
});

describe("planFlee with portals on every portal maze (line, grid, cross, Gaslamp)", () => {
  for (const { name, maze } of MAZES) {
    it(`${name}: fleeing from the partner end gives a deterministic plan from each portal end`, () => {
      const index = buildMazeIndex(maze);
      for (const l of maze.portals ?? []) {
        for (const [at, threat] of [[l.from, l.to], [l.to, l.from]] as const) {
          const a = planFlee(index, J(at), J(threat), null);
          expect(a.ok).toBe(true);
          expect(planFlee(index, J(at), J(threat), null)).toEqual(a);
        }
      }
    });
  }
});

describe("personalities see portals", () => {
  it("Drac look-ahead follows Woody's corridor only (ignores the portal)", () => {
    const woody = { pos: { kind: "corridor", corridorId: "A", distance: 9 } as Position, dir: -1 as const, heading: { x: -1, y: 0 } };
    const r = lookAheadTarget(idx, woody, 5);
    expect(r?.anchor).toBe(1);
    expect(r?.target).toEqual({ kind: "corridor", corridorId: "A", distance: 4 });
    const near = lookAheadTarget(idx, { ...woody, pos: { kind: "corridor", corridorId: "A", distance: 3 } }, 5);
    expect(near?.target).toEqual(J(1)); // J1 is 3 m away, so it is the target; the portal beyond it is not followed
  });

  it("Mummie candidates include the partner of a portal junction", () => {
    const view = (name: MonsterView["name"], pos: Position): MonsterView =>
      ({ name, pos, mode: "normal", released: true, charging: false, last: null }) as MonsterView;
    const monsters = [view("wolfy", J(2)), view("drac", J(2)), view("mummie", J(2)), view("franky", J(2))];
    const world = {
      woody: { pos: J(1), dir: 1, heading: { x: 1, y: 0 } },
      monsters,
      trail: [],
      beatIndex: 0,
      seed: 0,
      params: { chargeRange: 1, chargeStopRange: 1, lookAhead: 1, trailReach: 1, wanderEpochBeats: 1 },
    } as unknown as WorldSnapshot;
    const r = planMummieTarget(idx, monsters[2] as MonsterView, world);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    // Junction 1 has neighbours 2 (corridor) and 4 (portal). Others sit at 2, so 4 is farther (20 m) than 2 (0 m).
    expect(r.value.target).toEqual(J(4));
  });
});
