import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG } from "../../../game/config";
import { applyBeatPlans, destKeyOf, type BeatPlans } from "../../../game/sim/apply-plans";
import { createRound, type GameState, type SimContext } from "../../../game/sim/state";
import type { Corridor, Maze } from "../../../maze/types";
import { buildMazeIndex } from "../../../planner/maze-index";
import type { MonsterPlan } from "../../../planner/monster-types";
import type { Position, Traversal } from "../../../planner/types";

// J1(0,0) -A(100)- J2(100,0) -B(100)- J3(200,0); Woody starts at J1, the Den is J3.
const corridor = (id: string, from: number, to: number, x0: number, x1: number): Corridor => ({
  id, from, to, length: 100, polyline: [[x0, 0], [x1, 0]],
});
const maze: Maze = {
  generatorVersion: "t",
  attribution: "t",
  neighbourhoodId: "t",
  seed: 0,
  bbox: { south: 0, west: 0, north: 1, east: 1 },
  origin: { lat: 0, lon: 0 },
  junctions: [1, 2, 3].map((id) => ({ id, x: (id - 1) * 100, y: 0 })),
  corridors: [corridor("A", 1, 2, 0, 100), corridor("B", 2, 3, 100, 200)],
  treats: [],
  powerUps: [],
  puppyStart: 1,
  den: 3,
};
const ctx: SimContext = { maze, index: buildMazeIndex(maze), config: DEFAULT_CONFIG };

const J = (junctionId: number): Position => ({ kind: "junction", junctionId });
const stepBA: Traversal = { corridorId: "B", fromDistance: 100, toDistance: 0, fromJunction: 3, toJunction: 2 };
const stepAB: Traversal = { corridorId: "A", fromDistance: 100, toDistance: 0, fromJunction: 2, toJunction: 1 };

const mplan = (steps: Traversal[], destination: Position, intent: string, mode: "normal" | "frightened" = "normal"): MonsterPlan => ({
  plan: { steps, length: steps.length * 100 },
  destination,
  mode,
  charging: false,
  intentKind: "following",
  intent,
});

function state(over: Partial<GameState> = {}): GameState {
  const round = createRound(ctx, 0);
  const monsters = round.monsters.map((m, i) => (i === 0 ? { ...m, released: true } : m));
  return { ...round, screen: "playing", monsters, ...over };
}
const beatPlans = (p: MonsterPlan | null, over: Partial<BeatPlans> = {}): BeatPlans => ({
  beatIndex: 0,
  resetEpoch: 0,
  plans: [p, null, null, null],
  ...over,
});

describe("applyBeatPlans", () => {
  it("accepts a plan that starts at the monster and records the Plan_Change", () => {
    const out = applyBeatPlans(state(), ctx, beatPlans(mplan([stepBA], J(2), "following the scent")));
    const m = out.monsters[0]!;
    expect(m.plan).toEqual([stepBA]);
    expect(m.intent).toBe("following the scent");
    expect(m.intentSeq).toBe(1);
    expect(m.destKey).toBe("j2");
  });

  it("keeps intent and intentSeq for an equal destination, changes them for a new one", () => {
    const first = applyBeatPlans(state(), ctx, beatPlans(mplan([stepBA], J(2), "one")));
    const same = applyBeatPlans(first, ctx, beatPlans(mplan([stepBA], J(2), "two")));
    expect(same.monsters[0]!.intent).toBe("one");
    expect(same.monsters[0]!.intentSeq).toBe(1);
    const moved = applyBeatPlans(same, ctx, beatPlans(mplan([stepBA, stepAB], J(1), "three")));
    expect(moved.monsters[0]!.intent).toBe("three");
    expect(moved.monsters[0]!.intentSeq).toBe(2);
  });

  it("formats destination keys", () => {
    expect(destKeyOf(J(7))).toBe("j7");
    expect(destKeyOf({ kind: "corridor", corridorId: "A", distance: 12.5 })).toBe("cA@12.5");
  });

  it("replaces a plan that starts elsewhere with the off-beat local plan", () => {
    const out = applyBeatPlans(state(), ctx, beatPlans(mplan([stepAB], J(1), "bogus")));
    const m = out.monsters[0]!;
    expect(m.intent).not.toBe("bogus");
    expect(m.plan[0]).toEqual(stepBA); // Wolfy at J3 heads for Woody at J1 through B
  });

  it("replaces a plan whose mode differs", () => {
    const out = applyBeatPlans(state(), ctx, beatPlans(mplan([stepBA], J(2), "bogus", "frightened")));
    expect(out.monsters[0]!.intent).not.toBe("bogus");
  });

  it("plans off-beat when beatIndex or resetEpoch do not match", () => {
    for (const over of [{ beatIndex: 5 }, { resetEpoch: 3 }]) {
      const out = applyBeatPlans(state(), ctx, beatPlans(mplan([stepBA], J(2), "bogus"), over));
      expect(out.monsters[0]!.intent).not.toBe("bogus");
      expect(out.monsters[0]!.plan.length).toBeGreaterThan(0);
    }
  });

  it("leaves a monster with no plan where it is, and held monsters alone", () => {
    const s = state();
    const out = applyBeatPlans(s, ctx, beatPlans(null));
    expect(out.monsters).toEqual(s.monsters);
    expect(applyBeatPlans(s, ctx, undefined)).toBe(s);
    const held = applyBeatPlans(s, ctx, { ...beatPlans(null), plans: [null, mplan([stepBA], J(2), "x"), null, null] });
    expect(held.monsters[1]).toEqual(s.monsters[1]);
  });

  it("does not mutate its input", () => {
    const s = state();
    const before = JSON.stringify(s);
    applyBeatPlans(s, ctx, beatPlans(mplan([stepBA], J(2), "x")));
    expect(JSON.stringify(s)).toBe(before);
  });
});
