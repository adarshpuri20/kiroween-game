import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG } from "../../../game/config";
import type { SimContext, WoodyState } from "../../../game/sim/state";
import { advanceWoody, type WoodyInput } from "../../../game/sim/woody";
import { buildMazeIndex } from "../../../planner/maze-index";
import type { Corridor, Maze } from "../../../maze/types";

// Straight line: J1(0,0) -A(10)- J2(10,0) -B(2)- J3(12,0) -C(18)- J4(30,0).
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
  junctions: [1, 2, 3, 4].map((id, i) => ({ id, x: [0, 10, 12, 30][i] ?? 0, y: 0 })),
  corridors: [corridor("A", 1, 2, 0, 10), corridor("B", 2, 3, 10, 12), corridor("C", 3, 4, 12, 30)],
  treats: [
    { corridorId: "A", distance: 2 },
    { corridorId: "A", distance: 5 },
    { corridorId: "A", distance: 8 },
    { corridorId: "C", distance: 5 },
  ],
  powerUps: [{ junctionId: 2 }],
  puppyStart: 1,
  den: 4,
};

const ctx: SimContext = { maze, index: buildMazeIndex(maze), config: DEFAULT_CONFIG };

const atStart: WoodyState = { pos: { kind: "junction", junctionId: 1 }, dir: 1, heading: { x: 0, y: 0 }, arrivedBy: null, trail: [] };

function input(woody: WoodyState, dir: "left" | "right" | null = null, eaten?: boolean[], taken?: boolean[]): WoodyInput {
  return {
    woody,
    input: dir,
    treatsEaten: eaten ?? maze.treats.map(() => false),
    powerUpsTaken: taken ?? [false],
  };
}

const onA = (distance: number): WoodyState => ({
  pos: { kind: "corridor", corridorId: "A", distance },
  dir: 1,
  heading: { x: 1, y: 0 },
  arrivedBy: null, trail: [],
});

describe("advanceWoody", () => {
  it("awards 10 per Treat swept and uses the buffered press at the start", () => {
    const r = advanceWoody(input(atStart, "right"), ctx, 3);
    expect(r.treatsCollected).toBe(1);
    expect(r.scoreGain).toBe(10);
    expect(r.input).toBeNull();
    expect(r.travelled).toBe(3);
    expect(r.woody.pos).toEqual({ kind: "corridor", corridorId: "A", distance: 3 });
    expect(r.treatsEaten[0]).toBe(true);
  });

  it("waits at the start without a press", () => {
    const r = advanceWoody(input(atStart), ctx, 3);
    expect(r.travelled).toBe(0);
    expect(r.woody).toEqual(atStart);
  });

  it("awards 50 for a Power_Up at a Junction and carries the budget over", () => {
    const r = advanceWoody(input(onA(9.5)), ctx, 1);
    expect(r.tookPowerUp).toBe(true);
    expect(r.scoreGain).toBe(50);
    expect(r.powerUpsTaken[0]).toBe(true);
    expect(r.woody.pos).toEqual({ kind: "corridor", corridorId: "B", distance: 0.5 });
    expect(r.travelled).toBe(1);
  });

  it("does not award a Treat or Power_Up twice", () => {
    const first = advanceWoody(input(atStart, "right"), ctx, 6);
    expect(first.treatsCollected).toBe(2);
    const again = advanceWoody(input(onA(0), null, first.treatsEaten as boolean[]), ctx, 6);
    expect(again.scoreGain).toBe(0);
    const taken = advanceWoody(input(onA(9.5), null, undefined, [true]), ctx, 1);
    expect(taken.tookPowerUp).toBe(false);
    expect(taken.scoreGain).toBe(0);
  });

  it("collects every Treat in a fast Tick across several Corridors", () => {
    const r = advanceWoody(input(atStart, "right"), ctx, 20);
    expect(r.treatsCollected).toBe(4);
    expect(r.scoreGain).toBe(4 * 10 + 50);
    expect(r.travelled).toBe(20);
    expect(r.woody.pos).toEqual({ kind: "corridor", corridorId: "C", distance: 8 });
  });

  it("carries the budget through a short Corridor", () => {
    const r = advanceWoody(input(onA(9)), ctx, 4);
    expect(r.woody.pos).toEqual({ kind: "corridor", corridorId: "C", distance: 1 });
    expect(r.travelled).toBe(4);
  });

  it("stops at a Dead_End and discards the leftover budget", () => {
    const onC: WoodyState = {
      pos: { kind: "corridor", corridorId: "C", distance: 17 },
      dir: 1,
      heading: { x: 1, y: 0 },
      arrivedBy: null, trail: [],
    };
    const r = advanceWoody(input(onC), ctx, 5);
    expect(r.woody.pos).toEqual({ kind: "junction", junctionId: 4 });
    expect(r.travelled).toBe(1);
    expect(r.woody.arrivedBy).toEqual({ corridorId: "C", end: "end" });
    const still = advanceWoody(input(r.woody), ctx, 5);
    expect(still.travelled).toBe(0);
    expect(still.woody.pos).toEqual({ kind: "junction", junctionId: 4 });
    const back = advanceWoody(input(r.woody, "left"), ctx, 5);
    expect(back.woody.pos).toEqual({ kind: "corridor", corridorId: "C", distance: 13 });
    expect(back.woody.dir).toBe(-1);
  });

  it("does not mutate its inputs", () => {
    const eaten = Object.freeze(maze.treats.map(() => false));
    const taken = Object.freeze([false]);
    const woody = Object.freeze({ ...atStart });
    const r = advanceWoody({ woody, input: "right", treatsEaten: eaten, powerUpsTaken: taken }, ctx, 20);
    expect(eaten.every((e) => !e)).toBe(true);
    expect(r.treatsEaten).not.toBe(eaten);
  });
});
