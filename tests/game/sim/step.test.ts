import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG, frightenedSpeed, stepMetres, wolfySpeed } from "../../../game/config";
import { step } from "../../../game/sim/step";
import { createRound, type GameState, type SimContext, type Timers } from "../../../game/sim/state";
import type { Corridor, Maze, Treat } from "../../../maze/types";
import { buildMazeIndex } from "../../../planner/maze-index";
import type { Position } from "../../../planner/types";

// Straight line: J1(0,0) -A(100)- J2(100,0) -B(100)- J3(200,0). Start J1, Den J3, Power_Up at J2.
function corridor(id: string, from: number, to: number, x0: number, x1: number): Corridor {
  return { id, from, to, length: x1 - x0, polyline: [[x0, 0], [x1, 0]] };
}

function makeCtx(treats: Treat[], powerUps: { junctionId: number }[] = []): SimContext {
  const maze: Maze = {
    generatorVersion: "test",
    attribution: "test",
    neighbourhoodId: "test-stage",
    seed: 0,
    bbox: { south: 0, west: 0, north: 1, east: 1 },
    origin: { lat: 0, lon: 0 },
    junctions: [1, 2, 3].map((id, i) => ({ id, x: [0, 100, 200][i] ?? 0, y: 0 })),
    corridors: [corridor("A", 1, 2, 0, 100), corridor("B", 2, 3, 100, 200)],
    treats,
    powerUps,
    puppyStart: 1,
    den: 3,
  };
  return { maze, index: buildMazeIndex(maze), config: DEFAULT_CONFIG };
}

const two = makeCtx([{ corridorId: "A", distance: 20 }, { corridorId: "B", distance: 50 }], [{ junctionId: 2 }]);
const one = makeCtx([{ corridorId: "A", distance: 50 }]);

const on = (corridorId: string, distance: number): Position => ({ kind: "corridor", corridorId, distance });
const woodyOn = (corridorId: string, distance: number) => ({
  pos: on(corridorId, distance),
  dir: 1 as const,
  heading: { x: 1, y: 0 },
  arrivedBy: null,
  trail: [] as Position[],
});

type Monster0 = { pos: Position; plan: []; last: null };
type Over = Partial<GameState> & { wolfy?: Monster0 }; // `wolfy` places monster 0

/** A playing state; `wolfy` places monster 0 as released (mode follows the Frightened timer). */
function playing(ctx: SimContext, over: Over = {}, timers: Partial<Timers> = {}): GameState {
  const base = createRound(ctx, 0);
  const { wolfy, ...rest } = over;
  const monsters = base.monsters.map((m, i) =>
    i === 0
      ? {
          ...m,
          ...(wolfy ?? {}),
          mode: (timers.frightened ?? 0) > 0 ? ("frightened" as const) : ("normal" as const),
          released: wolfy !== undefined,
        }
      : m,
  );
  return { ...base, screen: "playing", monsters, ...rest, timers: { ...base.timers, countdown: 0, ...timers } };
}

const NORMAL = stepMetres(DEFAULT_CONFIG, wolfySpeed(DEFAULT_CONFIG));
const FRIGHT = stepMetres(DEFAULT_CONFIG, frightenedSpeed(DEFAULT_CONFIG));
const WOODY = stepMetres(DEFAULT_CONFIG, DEFAULT_CONFIG.woodySpeed);

function distanceOf(p: Position): number {
  return p.kind === "corridor" ? p.distance : Number.NaN;
}

describe("step", () => {
  it("runs one playing Tick in order: Woody sweeps, Wolfy moves, timers drop, tick + 1", () => {
    const s = playing(two, { woody: woodyOn("A", 19.5), wolfy: { pos: on("B", 50), plan: [], last: null } });
    const before = structuredClone(s);
    const r = step(s, two, []);
    expect(s).toEqual(before); // input not mutated
    expect(r.state.score).toBe(10);
    expect(r.state.treatsLeft).toBe(1);
    expect(distanceOf(r.state.woody.pos)).toBeCloseTo(19.5 + WOODY, 9);
    const wolfyPos = r.state.monsters[0]!.pos;
    expect(wolfyPos.kind === "corridor" && wolfyPos.corridorId).toBe("B");
    expect(distanceOf(wolfyPos)).toBeCloseTo(50 - NORMAL, 9);
    expect(r.state.beat).toEqual({ index: 0, phase: 1 });
    expect(r.state.tick).toBe(1);
    expect(r.state.treatsEaten).not.toBe(s.treatsEaten);
    expect(r.state.powerUpsTaken).toBe(s.powerUpsTaken);
    expect(r.effects).toEqual([{ kind: "highScore", neighbourhoodId: "test-stage", value: 10 }]);
  });

  it("does not advance time on paused and game over Screens", () => {
    for (const screen of ["paused", "gameOver"] as const) {
      const s = playing(two, { screen });
      const r = step(s, two, []);
      expect(r.state).toBe(s);
      expect(r.effects).toEqual([]);
    }
  });

  it("the last Treat wins over a catch in the same Tick", () => {
    const s = playing(one, { woody: woodyOn("A", 49.5), wolfy: { pos: on("A", 52), plan: [], last: null } });
    const r = step(s, one, []);
    expect(r.state.screen).toBe("stageCleared");
    expect(r.state.lives).toBe(3);
    expect(r.state.treatsLeft).toBe(0);
    expect(r.state.monsters).toBe(s.monsters);
  });

  it("a Power_Up switches Wolfy to frightened in the same Tick", () => {
    const s = playing(two, {
      woody: woodyOn("A", 99.5),
      wolfy: { pos: on("B", 50), plan: [], last: null },
      treatsEaten: [true, false],
      treatsLeft: 1,
    }, { frightened: 100 });
    const r = step(s, two, []);
    expect(r.state.powerUpsTaken).toEqual([true]);
    expect(r.state.score).toBe(50);
    expect(r.state.chain).toBe(0);
    expect(r.state.timers.frightened).toBe(479); // restarted at 480, not stacked on 100
    expect(distanceOf(r.state.monsters[0]!.pos)).toBeCloseTo(50 + FRIGHT, 9); // flees away from Woody
  });

  it("frightened expiry resumes chasing at once", () => {
    const s = playing(two, { woody: woodyOn("A", 10), wolfy: { pos: on("B", 50), plan: [], last: null } }, { frightened: 1 });
    const r1 = step(s, two, []);
    expect(distanceOf(r1.state.monsters[0]!.pos)).toBeCloseTo(50 + FRIGHT, 9);
    expect(r1.state.timers.frightened).toBe(0);
    const r2 = step(r1.state, two, []);
    expect(r2.state.monsters[0]!.mode).toBe("normal");
    expect(distanceOf(r2.state.monsters[0]!.pos)).toBeCloseTo(50 + FRIGHT - NORMAL, 9);
  });

  it("a frightened catch scores 200, sends Wolfy to the Den and costs no life", () => {
    const s = playing(two, {
      woody: woodyOn("B", 40),
      wolfy: { pos: on("B", 42), plan: [], last: null },
      treatsEaten: [true, false],
      treatsLeft: 1,
    }, { frightened: 100 });
    const r = step(s, two, []);
    expect(r.state.score).toBe(200);
    expect(r.state.lives).toBe(3);
    expect(r.state.screen).toBe("playing");
    expect(r.state.monsters[0]!.pos).toEqual({ kind: "junction", junctionId: 3 });
    expect(r.state.timers.frightened).toBe(99); // the shared timer keeps running (10.4)
    expect(r.state.monsters[0]!.denWait).toBe(179);
  });

  it("a normal catch costs one life and restarts the countdown", () => {
    const s = playing(two, {
      woody: woodyOn("B", 40),
      wolfy: { pos: on("B", 42), plan: [], last: null },
      treatsEaten: [true, false],
      treatsLeft: 1,
    });
    const r = step(s, two, []);
    expect(r.state.lives).toBe(2);
    expect(r.state.screen).toBe("countdown");
  });
});
