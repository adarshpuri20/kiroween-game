import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG, frightenedSpeed, stepMetres, wolfySpeed } from "../../../game/config";
import type { SimContext, Timers, WolfyState } from "../../../game/sim/state";
import { advanceWolfy } from "../../../game/sim/wolfy";
import type { Corridor, Maze } from "../../../maze/types";
import { buildMazeIndex } from "../../../planner/maze-index";
import type { Position } from "../../../planner/types";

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

const J = (junctionId: number): Position => ({ kind: "junction", junctionId });
const on = (corridorId: string, distance: number): Position => ({ kind: "corridor", corridorId, distance });
const wolfyAt = (pos: Position): WolfyState => ({ pos, plan: [], last: null });
const timers = (over: Partial<Timers> = {}): Timers => ({
  countdown: 0, grace: 0, frightened: 0, denWait: 0, replan: 0, stageClear: 0, ...over,
});

const NORMAL = stepMetres(DEFAULT_CONFIG, wolfySpeed(DEFAULT_CONFIG));
const FRIGHT = stepMetres(DEFAULT_CONFIG, frightenedSpeed(DEFAULT_CONFIG));

describe("advanceWolfy", () => {
  it("replans every 60 Ticks", () => {
    let w = wolfyAt(J(3));
    let t = timers();
    const replanTicks: number[] = [];
    for (let tick = 0; tick < 130; tick++) {
      const r = advanceWolfy(w, J(1), t, ctx);
      if (r.timers.replan === 60) replanTicks.push(tick);
      w = r.wolfy;
      t = { ...r.timers, replan: Math.max(0, r.timers.replan - 1) };
    }
    expect(replanTicks).toEqual([0, 60, 120]);
  });

  it("starts the first step at the exact Position and moves by one Tick of speed", () => {
    const r = advanceWolfy(wolfyAt(on("B", 30)), J(1), timers(), ctx);
    expect(r.wolfy.plan[0]?.fromDistance).toBe(30);
    expect(r.wolfy.pos).toEqual(on("B", 30 - NORMAL));
  });

  it("is held at the Den during grace and den wait", () => {
    const w = wolfyAt(J(3));
    for (const t of [timers({ grace: 5 }), timers({ denWait: 5 }), timers({ grace: 1, frightened: 9 })]) {
      const r = advanceWolfy(w, J(1), t, ctx);
      expect(r.wolfy).toBe(w);
      expect(r.timers).toBe(t);
    }
  });

  it("holds at the end of the plan in normal mode and records last", () => {
    const w = wolfyAt(on("A", 99.9));
    const r1 = advanceWolfy(w, J(2), timers(), ctx);
    expect(r1.wolfy.pos).toEqual(J(2));
    expect(r1.wolfy.plan).toEqual([]);
    expect(r1.wolfy.last?.corridorId).toBe("A");
    const r2 = advanceWolfy(r1.wolfy, J(2), timers({ replan: 30 }), ctx);
    expect(r2.wolfy.pos).toEqual(J(2));
  });

  it("flees at the slower speed, away from Woody", () => {
    const r = advanceWolfy(wolfyAt(J(2)), J(1), timers({ frightened: 100 }), ctx);
    expect(r.wolfy.pos).toEqual(on("B", FRIGHT));
  });

  it("plans a new flee step at once when a frightened step ends", () => {
    const r = advanceWolfy(wolfyAt(on("A", 99.8)), J(1), timers({ frightened: 100 }), ctx);
    expect(r.wolfy.last?.corridorId).toBe("A");
    expect(r.wolfy.pos.kind).toBe("corridor");
    if (r.wolfy.pos.kind === "corridor") {
      expect(r.wolfy.pos.corridorId).toBe("B");
      expect(r.wolfy.pos.distance).toBeCloseTo(FRIGHT - 0.2, 9);
    }
  });

  it("leaves Wolfy in place with an empty plan on a PlannerError", () => {
    const lost = wolfyAt(on("nope", 5));
    const r = advanceWolfy({ ...lost, plan: [{ corridorId: "A", fromDistance: 0, toDistance: 5, fromJunction: 1, toJunction: null }] }, J(1), timers(), ctx);
    expect(r.wolfy.pos).toEqual(on("nope", 5));
    expect(r.wolfy.plan).toEqual([]);
    const f = advanceWolfy(lost, J(1), timers({ frightened: 10 }), ctx);
    expect(f.wolfy.pos).toEqual(on("nope", 5));
    expect(f.wolfy.plan).toEqual([]);
  });

  it("does not mutate its inputs", () => {
    const w = wolfyAt(on("B", 30));
    const t = timers();
    const before = JSON.stringify([w, t]);
    advanceWolfy(w, J(1), t, ctx);
    expect(JSON.stringify([w, t])).toBe(before);
  });

  it("contains no pathfinding, randomness, clock or console", () => {
    const src = readFileSync("game/sim/wolfy.ts", "utf8").replace(/\/\/.*$/gm, "");
    expect(src).not.toMatch(/dijkstra|heap|distancesFrom|Math\.random|Date\.now|new Date|performance\.now|console\./i);
    expect(src).toMatch(/planRoute/);
    expect(src).toMatch(/planFlee/);
  });
});
