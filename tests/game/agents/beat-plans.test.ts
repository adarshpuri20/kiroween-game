import { describe, expect, it } from "vitest";
import { chooseSource, predictStarts } from "../../../game/agents/beat-plans";
import { DEFAULT_CONFIG } from "../../../game/config";
import type { MonsterState } from "../../../game/sim/monster-state";
import { advanceMonster } from "../../../game/sim/monsters";
import { createRound, type SimContext } from "../../../game/sim/state";
import type { Corridor, Maze } from "../../../maze/types";
import type { MonsterPlan } from "../../../planner/monster-types";
import { buildMazeIndex } from "../../../planner/maze-index";
import type { Traversal } from "../../../planner/types";
import { heldMonsters, worldAt } from "../../support/monsters";

// Straight line: J1(0,0) -A(100)- J2(100,0) -B(100)- J3(200,0).
function corridor(id: string, from: number, to: number, x0: number, x1: number): Corridor {
  return { id, from, to, length: x1 - x0, polyline: [[x0, 0], [x1, 0]] };
}
const maze: Maze = {
  generatorVersion: "test",
  attribution: "test",
  neighbourhoodId: "test",
  seed: 0,
  bbox: { south: 0, west: 0, north: 1, east: 1 },
  origin: { lat: 0, lon: 0 },
  junctions: [1, 2, 3].map((id, i) => ({ id, x: [0, 100, 200][i] ?? 0, y: 0 })),
  corridors: [corridor("A", 1, 2, 0, 100), corridor("B", 2, 3, 100, 200)],
  treats: [],
  powerUps: [],
  puppyStart: 1,
  den: 3,
};
const ctx: SimContext = { maze, index: buildMazeIndex(maze), config: DEFAULT_CONFIG };

const stepA: Traversal = { corridorId: "A", fromDistance: 0, toDistance: 100, fromJunction: 1, toJunction: 2 };
const stepB: Traversal = { corridorId: "B", fromDistance: 0, toDistance: 100, fromJunction: 2, toJunction: 3 };

function stateWith(m: Partial<MonsterState>) {
  const base = createRound(ctx, 0);
  const monsters = heldMonsters({ kind: "junction", junctionId: 1 }).map((h, i) =>
    i === 0 ? { ...h, released: true, ...m } : h,
  );
  return { ...base, screen: "playing" as const, monsters };
}

const mplan = (over: Partial<MonsterPlan> = {}): MonsterPlan => ({
  plan: { steps: [stepA], length: 100 },
  destination: { kind: "junction", junctionId: 2 },
  mode: "normal",
  charging: false,
  intentKind: "following",
  intent: "following",
  ...over,
});

describe("predictStarts", () => {
  it("equals the position after 60 Ticks of the Simulation's monster movement", () => {
    const state = stateWith({ plan: [stepA, stepB] });
    const world = worldAt({ kind: "junction", junctionId: 3 }, DEFAULT_CONFIG);
    let m = state.monsters[0]!;
    for (let i = 0; i < 60; i++) m = advanceMonster(m, world, false, ctx);
    const predicted = predictStarts(state, ctx);
    expect(predicted).toHaveLength(1);
    expect(predicted[0]!.name).toBe("wolfy");
    expect(predicted[0]!.pos).toEqual(m.pos);
    expect(predicted[0]!.last).toEqual(m.last);
  });

  it("does not mutate the state and skips held monsters", () => {
    const state = stateWith({ plan: [stepA] });
    const before = JSON.stringify(state);
    predictStarts(state, ctx);
    expect(JSON.stringify(state)).toBe(before);
  });
});

describe("chooseSource", () => {
  it("uses the server plan when in time and equal", () => {
    const r = chooseSource(mplan(), { plan: mplan(), arrivedMs: 100 }, 150);
    expect(r.source).toBe("server");
    expect(r.mismatch).toBe(false);
  });

  it("uses the local plan when there is no server result or it is late", () => {
    expect(chooseSource(mplan(), null, 150)).toMatchObject({ source: "local", mismatch: false });
    expect(chooseSource(mplan(), { plan: mplan(), arrivedMs: 151 }, 150)).toMatchObject({
      source: "local",
      mismatch: false,
    });
  });

  it("uses the local plan and reports a mismatch for an in-time different plan", () => {
    const local = mplan();
    const r = chooseSource(local, { plan: mplan({ intent: "other" }), arrivedMs: 10 }, 150);
    expect(r).toEqual({ plan: local, source: "local", mismatch: true });
  });
});
