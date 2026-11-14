import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { assertNoTunnelling, DEFAULT_CONFIG, frightenedSpeed, stepMetres, wolfySpeed } from "../../../game/config";
import type { MonsterState } from "../../../game/sim/monster-state";
import { advanceMonster, monsterSpeed, moveAlongPlan } from "../../../game/sim/monsters";
import type { SimContext } from "../../../game/sim/state";
import type { Corridor, Maze } from "../../../maze/types";
import { MONSTER_ORDER } from "../../../planner/monster-types";
import { buildMazeIndex } from "../../../planner/maze-index";
import type { Position, Traversal } from "../../../planner/types";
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

const J = (junctionId: number): Position => ({ kind: "junction", junctionId });
const on = (corridorId: string, distance: number): Position => ({ kind: "corridor", corridorId, distance });
const wolfyAt = (pos: Position, over: Partial<MonsterState> = {}): MonsterState => ({
  ...heldMonsters(pos)[0]!,
  released: true,
  ...over,
});
const scared = (pos: Position): MonsterState => wolfyAt(pos, { mode: "frightened" });
const world = (woody: Position) => worldAt(woody, DEFAULT_CONFIG);
const advance = (m: MonsterState, woody: Position, replan: boolean): MonsterState =>
  advanceMonster(m, world(woody), replan, ctx);

const NORMAL = stepMetres(DEFAULT_CONFIG, wolfySpeed(DEFAULT_CONFIG));
const FRIGHT = stepMetres(DEFAULT_CONFIG, frightenedSpeed(DEFAULT_CONFIG));
const c = DEFAULT_CONFIG;

describe("monsterSpeed", () => {
  it("gives 45 m/s to Wolfy, Drac and Franky when normal", () => {
    for (const n of ["wolfy", "drac", "franky"] as const) expect(monsterSpeed(c, n, "normal", false)).toBeCloseTo(45, 9);
  });

  it("gives Mummie 0.8 of the normal speed, 36 m/s", () => {
    expect(monsterSpeed(c, "mummie", "normal", false)).toBeCloseTo(36, 9);
    expect(monsterSpeed(c, "mummie", "normal", false) / monsterSpeed(c, "wolfy", "normal", false)).toBeCloseTo(0.8, 9);
  });

  it("gives Franky 49.5 m/s while charging, below Woody's 50 m/s", () => {
    expect(c.chargeBoost).toBe(1.1);
    const s = monsterSpeed(c, "franky", "normal", true);
    expect(s).toBeCloseTo(49.5, 9);
    expect(s).toBeLessThan(c.woodySpeed);
  });

  it("gives every monster 25 m/s when frightened, charging or not", () => {
    for (const n of MONSTER_ORDER) {
      expect(monsterSpeed(c, n, "frightened", false)).toBeCloseTo(25, 9);
      expect(monsterSpeed(c, n, "frightened", true)).toBeCloseTo(25, 9);
    }
  });

  it("keeps assertNoTunnelling true for the defaults and false for a tiny catch radius", () => {
    expect(assertNoTunnelling(c)).toBe(true);
    expect(assertNoTunnelling({ ...c, catchRadius: 0.5 })).toBe(false);
    // The fastest monster speed counts: a big charge boost needs a bigger radius.
    expect(assertNoTunnelling({ ...c, chargeBoost: 3, catchRadius: 1.0 })).toBe(false);
  });
});

describe("moveAlongPlan", () => {
  const step: Traversal = { corridorId: "A", fromDistance: 0, toDistance: 100, fromJunction: 1, toJunction: 2 };

  it("moves the given metres along the plan without planning", () => {
    const m = moveAlongPlan(wolfyAt(J(1), { plan: [step] }), 10);
    expect(m.pos).toEqual(on("A", 10));
  });

  it("holds and records last at the end of the plan", () => {
    const m = moveAlongPlan(wolfyAt(on("A", 99), { plan: [step] }), 10);
    expect(m.pos).toEqual(J(2));
    expect(m.plan).toEqual([]);
    expect(m.last).toEqual(step);
  });

  it("moves Mummie 36/60 m per Tick through advanceMonster", () => {
    const mummie = { ...heldMonsters(J(1))[2]!, released: true, plan: [step] };
    const r = advance(mummie, J(3), false);
    expect(r.pos).toEqual(on("A", 36 / 60));
  });
});

describe("advanceMonster", () => {
  it("plans only when asked to replan", () => {
    const withPlan = advance(wolfyAt(J(3)), J(1), true);
    expect(withPlan.plan.length).toBeGreaterThan(0);
    const idle = advance(wolfyAt(J(3)), J(1), false);
    expect(idle.pos).toEqual(J(3));
    expect(idle.plan).toEqual([]);
  });

  it("starts the first step at the exact Position and moves by one Tick of speed", () => {
    const r = advance(wolfyAt(on("B", 30)), J(1), true);
    expect(r.plan[0]?.fromDistance).toBe(30);
    expect(r.pos).toEqual(on("B", 30 - NORMAL));
  });

  it("holds at the end of the plan in normal mode and records last", () => {
    const r1 = advance(wolfyAt(on("A", 99.9)), J(2), true);
    expect(r1.pos).toEqual(J(2));
    expect(r1.plan).toEqual([]);
    expect(r1.last?.corridorId).toBe("A");
    expect(advance(r1, J(2), false).pos).toEqual(J(2));
  });

  it("flees at the slower speed, away from Woody", () => {
    const r = advance(scared(J(2)), J(1), true);
    expect(r.pos).toEqual(on("B", FRIGHT));
  });

  it("plans a new flee step at once when a frightened step ends", () => {
    const r = advance(scared(on("A", 99.8)), J(1), true);
    expect(r.last?.corridorId).toBe("A");
    expect(r.pos.kind).toBe("corridor");
    if (r.pos.kind === "corridor") {
      expect(r.pos.corridorId).toBe("B");
      expect(r.pos.distance).toBeCloseTo(FRIGHT - 0.2, 9);
    }
  });

  it("leaves the monster in place with an empty plan on a PlannerError", () => {
    const lost = wolfyAt(on("nope", 5));
    const r = advance(
      { ...lost, plan: [{ corridorId: "A", fromDistance: 0, toDistance: 5, fromJunction: 1, toJunction: null }] },
      J(1),
      true,
    );
    expect(r.pos).toEqual(on("nope", 5));
    expect(r.plan).toEqual([]);
    const f = advance({ ...lost, mode: "frightened" }, J(1), true);
    expect(f.pos).toEqual(on("nope", 5));
    expect(f.plan).toEqual([]);
  });

  it("does not mutate its inputs", () => {
    const w = wolfyAt(on("B", 30));
    const before = JSON.stringify(w);
    advance(w, J(1), true);
    expect(JSON.stringify(w)).toBe(before);
  });

  it("contains no pathfinding, randomness, clock or console", () => {
    const src = readFileSync("game/sim/monsters.ts", "utf8").replace(/\/\/.*$/gm, "");
    expect(src).not.toMatch(/dijkstra|heap|distancesFrom|planRoute|planFlee|Math\.random|Date\.now|new Date|performance\.now|console\./i);
    expect(src).toMatch(/planMonster/);
  });
});
