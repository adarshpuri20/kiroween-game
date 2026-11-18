// Scenario unit tests for the gameplay rules (Requirement 18), on a small hand-built Maze.
// No browser, no network, no storage: only the pure Simulation.
//
//   J1(0,0) -A(100)- J2(100,0) -B(100)- J3(200,0)      Puppy_Start J1, Den J3 (Dead_End)
//                       |
//                      C(100) up to J4(100,100)       Dead_End; makes J2 a T Junction
import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG } from "../../../game/config";
import type { InputEvent } from "../../../game/sim/events";
import { createRound, type GameState, type SimContext, type Timers } from "../../../game/sim/state";
import { step } from "../../../game/sim/step";
import type { Corridor, Maze, PowerUp, Treat } from "../../../maze/types";
import type { Position } from "../../../planner/types";
import { makeCtx, runSim } from "../../support/sim-run";

function corridor(id: string, from: number, to: number, polyline: [number, number][], length: number): Corridor {
  return { id, from, to, length, polyline };
}

function scenarioCtx(treats: Treat[], powerUps: PowerUp[] = []): SimContext {
  const maze: Maze = {
    generatorVersion: "test",
    attribution: "test",
    neighbourhoodId: "scenario-stage",
    seed: 0,
    bbox: { south: 0, west: 0, north: 1, east: 1 },
    origin: { lat: 0, lon: 0 },
    junctions: [
      { id: 1, x: 0, y: 0 },
      { id: 2, x: 100, y: 0 },
      { id: 3, x: 200, y: 0 },
      { id: 4, x: 100, y: 100 },
    ],
    corridors: [
      corridor("A", 1, 2, [[0, 0], [100, 0]], 100),
      corridor("B", 2, 3, [[100, 0], [200, 0]], 100),
      corridor("C", 2, 4, [[100, 0], [100, 100]], 100),
    ],
    treats,
    powerUps,
    puppyStart: 1,
    den: 3,
  };
  return makeCtx(maze);
}

const on = (corridorId: string, distance: number): Position => ({ kind: "corridor", corridorId, distance });
const J = (junctionId: number): Position => ({ kind: "junction", junctionId });
const woodyOn = (corridorId: string, distance: number) => ({
  pos: on(corridorId, distance),
  dir: 1 as const,
  heading: { x: 1, y: 0 },
  arrivedBy: null,
  trail: [] as Position[],
});
const wolfyAt = (pos: Position): Monster0 => ({ pos, plan: [], last: null });

type Monster0 = { pos: Position; plan: []; last: null };
type Over = Partial<GameState> & { wolfy?: Monster0 }; // `wolfy` places monster 0
type TimerOver = Partial<Timers> & { denWait?: number }; // `denWait` is monster 0's Den_Wait

/** A `playing` state with no countdown; `timers` overrides single timers. */
function playing(ctx: SimContext, over: Over = {}, timers: TimerOver = {}, highScore = 0): GameState {
  const base = createRound(ctx, highScore);
  const { wolfy, ...rest } = over;
  const { denWait = 0, ...realTimers } = timers;
  const grace = realTimers.grace ?? 0;
  const monsters = base.monsters.map((m, i) =>
    i === 0
      ? {
          ...m,
          ...(wolfy ?? {}),
          denWait,
          mode: (realTimers.frightened ?? 0) > 0 ? ("frightened" as const) : ("normal" as const),
          released: wolfy !== undefined && denWait === 0 && grace === 0,
        }
      : m,
  );
  return { ...base, screen: "playing", monsters, ...rest, timers: { ...base.timers, countdown: 0, ...realTimers } };
}

const WOODY_STEP = DEFAULT_CONFIG.woodySpeed / DEFAULT_CONFIG.tickRate; // 50 / 60 m
const WOLFY_STEP = WOODY_STEP * DEFAULT_CONFIG.wolfySpeedRatio; // 0.75 m
const dist = (p: Position): number => (p.kind === "corridor" ? p.distance : Number.NaN);

/** Woody 2 m behind Wolfy on Corridor B, a catch in the next Tick. Treat A 20 stays uneaten. */
function catchSetup(ctx: SimContext, over: Over = {}, timers: TimerOver = {}): GameState {
  return playing(ctx, { woody: woodyOn("B", 40), wolfy: wolfyAt(on("B", 42)), ...over }, { ...timers });
}

describe("scenarios: input (18.2, 18.3)", () => {
  const ctx = scenarioCtx([{ corridorId: "A", distance: 20 }]);

  it("a press mid-Corridor is buffered and taken at the next Junction (18.2)", () => {
    const s = playing(ctx, { woody: woodyOn("A", 99.5) }, { grace: 1000 });
    const r = step(s, ctx, [{ type: "dir", dir: "up" }]);
    expect(r.state.woody.pos.kind).toBe("corridor");
    expect(r.state.woody.pos.kind === "corridor" && r.state.woody.pos.corridorId).toBe("C");
    expect(dist(r.state.woody.pos)).toBeCloseTo(WOODY_STEP - 0.5, 9);
    expect(r.state.input).toBeNull();
  });

  it("with no press, Woody goes straight on at the Junction (18.2)", () => {
    const s = playing(ctx, { woody: woodyOn("A", 99.5) }, { grace: 1000 });
    const r = step(s, ctx, []);
    expect(r.state.woody.pos.kind === "corridor" && r.state.woody.pos.corridorId).toBe("B");
  });

  it("an opposite press reverses Woody in the same Tick, at the same distance (18.3)", () => {
    const s = playing(ctx, { woody: woodyOn("A", 50) }, { grace: 1000 });
    const r = step(s, ctx, [{ type: "dir", dir: "left" }]);
    expect(r.state.woody.dir).toBe(-1);
    expect(dist(r.state.woody.pos)).toBeCloseTo(50 - WOODY_STEP, 9);
    expect(r.state.input).toBeNull();
  });
});

describe("scenarios: countdown input buffer (15.2)", () => {
  const ctx = scenarioCtx([{ corridorId: "A", distance: 20 }]);

  it("buffers the latest press in the countdown and Woody takes it when play starts", () => {
    const base = createRound(ctx, 0);
    // Woody waits at the T Junction J2 with no heading, so the buffered press decides the Corridor.
    const start: GameState = { ...base, woody: { pos: J(2), dir: 1, heading: { x: 0, y: 0 }, arrivedBy: null, trail: [] } };
    const ticks: InputEvent[][] = [[{ type: "dir", dir: "right" }, { type: "dir", dir: "up" }]];
    for (let i = 0; i < 180; i++) ticks.push([]);
    const { states } = runSim(ctx, start, ticks);

    expect(states[0]?.input).toBe("up"); // the latest press replaced the older one
    expect(states[178]?.screen).toBe("countdown");
    expect(states[178]?.woody.pos).toEqual(J(2)); // frozen during the countdown
    expect(states[179]?.screen).toBe("playing");
    expect(states[179]?.woody.pos).toEqual(J(2)); // play starts, Woody has not moved yet
    expect(states[179]?.input).toBe("up");

    const first = states[180] as GameState; // first playing Tick
    expect(first.woody.pos.kind === "corridor" && first.woody.pos.corridorId).toBe("C");
    expect(first.input).toBeNull();
  });
});

describe("scenarios: Power_Up during Den_Wait (12.5)", () => {
  // Woody takes the Power_Up at J2 on Tick 1 and turns up into Corridor C (a Dead_End), away from the Den.
  const ctx = scenarioCtx([{ corridorId: "A", distance: 20 }], [{ junctionId: 2 }]);
  const frightenedStep = (DEFAULT_CONFIG.woodySpeed * DEFAULT_CONFIG.frightenedSpeedRatio) / DEFAULT_CONFIG.tickRate;
  const normalStep = (DEFAULT_CONFIG.woodySpeed * DEFAULT_CONFIG.wolfySpeedRatio) / DEFAULT_CONFIG.tickRate;
  const releaseTicks = (): InputEvent[][] => {
    const ticks: InputEvent[][] = [[{ type: "dir", dir: "up" }]];
    for (let i = 0; i < 180; i++) ticks.push([]);
    return ticks;
  };

  it("a Power_Up taken in Den_Wait releases Wolfy frightened, because the timer still runs", () => {
    const s = playing(ctx, { woody: woodyOn("A", 99.5), wolfy: wolfyAt(J(3)) }, { grace: 0, denWait: 180, frightened: 0 });
    const { states } = runSim(ctx, s, releaseTicks());

    expect(states[0]?.timers.frightened).toBe(479);
    expect(states[179]?.monsters[0]?.denWait).toBe(0);
    expect(states[179]?.timers.frightened).toBeGreaterThan(0);
    expect(states[179]?.monsters[0]?.pos).toEqual(J(3));

    const released = states[180] as GameState;
    const wolfyPos = released.monsters[0]!.pos;
    expect(released.lives).toBe(3);
    // Wolfy left the Den (the end of Corridor B at distance 100) by exactly one frightened step.
    expect(wolfyPos.kind === "corridor" && wolfyPos.corridorId).toBe("B");
    expect(100 - dist(wolfyPos)).toBeCloseTo(frightenedStep, 9);
  });

  it("Wolfy is released in normal mode when Frightened_Mode ran out during Den_Wait", () => {
    const noPower = scenarioCtx([{ corridorId: "A", distance: 20 }]);
    const s = playing(noPower, { woody: woodyOn("A", 99.5), wolfy: wolfyAt(J(3)) }, { grace: 0, denWait: 180, frightened: 100 });
    const { states } = runSim(noPower, s, releaseTicks());

    expect(states[179]?.monsters[0]?.denWait).toBe(0);
    expect(states[179]?.timers.frightened).toBe(0);
    const released = states[180] as GameState;
    const wolfyPos = released.monsters[0]!.pos;
    expect(wolfyPos.kind === "corridor" && wolfyPos.corridorId).toBe("B");
    expect(100 - dist(wolfyPos)).toBeCloseTo(normalStep, 9);
  });
});

describe("scenarios: stage clear and restart (18.5)", () => {
  const ctx = scenarioCtx([{ corridorId: "A", distance: 50 }], [{ junctionId: 2 }]);

  it("the last Treat clears the Stage and 180 Ticks later it restarts, keeping score and lives", () => {
    // Power_Up taken first so the kept score is more than one Treat.
    const s = playing(ctx, { woody: woodyOn("A", 49.5), score: 300, lives: 2, powerUpsTaken: [true] }, { grace: 1000 });
    const first = runSim(ctx, s, 1);
    expect(first.final.screen).toBe("stageCleared");
    expect(first.final.treatsLeft).toBe(0);
    expect(first.final.score).toBe(310);
    expect(first.final.timers.stageClear).toBe(180);

    const wait = runSim(ctx, first.final, 179);
    expect(wait.states.every((x) => x.screen === "stageCleared")).toBe(true);
    expect(wait.final.timers.stageClear).toBe(1);

    const restart = runSim(ctx, wait.final, 1).final;
    expect(restart.screen).toBe("countdown");
    expect(restart.score).toBe(310);
    expect(restart.lives).toBe(2);
    expect(restart.treatsLeft).toBe(1);
    expect(restart.treatsEaten).toEqual([false]);
    expect(restart.powerUpsTaken).toEqual([false]);
    expect(restart.woody.pos).toEqual(J(1));
    expect(restart.monsters[0]?.pos).toEqual(J(3));
  });

  it("keys are ignored while the Stage is cleared", () => {
    const s = playing(ctx, { woody: woodyOn("A", 49.5) }, { grace: 1000 });
    const cleared = runSim(ctx, s, 1).final;
    const keyed = runSim(ctx, cleared, [[{ type: "dir", dir: "up" }, { type: "pause" }]]).final;
    expect(keyed.screen).toBe("stageCleared");
    expect(keyed.input).toBeNull();
  });
});

describe("scenarios: catch, grace and game over (18.6)", () => {
  const ctx = scenarioCtx([{ corridorId: "A", distance: 20 }]);

  it("a catch costs one life, resets both movers and starts the 120 Tick grace after the countdown", () => {
    const hit = step(catchSetup(ctx, { score: 40 }), ctx, []).state;
    expect(hit.screen).toBe("deathBeat");
    const caught = runSim(ctx, hit, 60).final;
    expect(caught.lives).toBe(2);
    expect(caught.screen).toBe("countdown");
    expect(caught.score).toBe(40);
    expect(caught.resetEpoch).toBe(1);
    expect(caught.woody.pos).toEqual(J(1));
    expect(caught.monsters.every((m) => m.pos.kind === "junction" && m.pos.junctionId === 3 && m.denWait === 0)).toBe(true);
    expect(caught.timers.frightened).toBe(0);

    const afterCountdown = runSim(ctx, caught, 120).final; // the beat took the first 60 of the 180 Ticks
    expect(afterCountdown.screen).toBe("playing");
    expect(afterCountdown.timers.grace).toBe(120);

    const grace = runSim(ctx, afterCountdown, 120);
    expect(grace.states.every((x) => x.monsters[0]!.pos.kind === "junction")).toBe(true);
    expect(grace.states.every((x) => (x.monsters[0]!.pos as { junctionId?: number }).junctionId === 3)).toBe(true);
    expect(grace.final.timers.grace).toBe(0);

    const moving = runSim(ctx, grace.final, 1).final;
    expect(moving.monsters[0]!.pos).not.toEqual(J(3));
  });

  it("the third lost life leads to gameOver", () => {
    let s = step(catchSetup(ctx), ctx, []).state;
    expect(s.lives).toBe(2);
    s = runSim(ctx, s, 180).final; // 60 beat + 120 countdown
    s = step(catchSetup(ctx, { lives: s.lives, resetEpoch: s.resetEpoch }), ctx, []).state;
    expect(s.lives).toBe(1);
    expect(s.screen).toBe("deathBeat");
    s = runSim(ctx, s, 180).final;
    const hit = step(catchSetup(ctx, { lives: s.lives, resetEpoch: s.resetEpoch }), ctx, []);
    expect(hit.state.lives).toBe(0);
    expect(hit.state.screen).toBe("deathBeat");
    const last = { state: runSim(ctx, hit.state, 60).final };
    expect(last.state.screen).toBe("gameOver");
    const later = step(last.state, ctx, []);
    expect(later.state.screen).toBe("gameOver");
    expect(later.state.lives).toBe(0);
  });

  it("play again starts a fresh round on the Game over Screen", () => {
    const over = runSim(ctx, step(catchSetup(ctx, { lives: 1, score: 70 }), ctx, []).state, 60).final;
    expect(over.screen).toBe("gameOver");
    const events: InputEvent[] = [{ type: "playAgain" }];
    const fresh = step(over, ctx, events).state;
    expect(fresh.lives).toBe(3);
    expect(fresh.score).toBe(0);
    expect(fresh.screen).toBe("countdown");
  });
});

describe("scenarios: Frightened mode (18.7)", () => {
  it("lasts 480 Ticks and a second Power_Up restarts it to 480", () => {
    const ctx = scenarioCtx([{ corridorId: "A", distance: 10 }], [{ junctionId: 2 }, { junctionId: 3 }]);
    // Wolfy is held by a long grace so only the timers and Woody are under test.
    const s = playing(ctx, { woody: woodyOn("A", 99.5) }, { grace: 2000 });
    const { states } = runSim(ctx, s, 700);

    expect(states[0]?.powerUpsTaken).toEqual([true, false]);
    expect(states[0]?.timers.frightened).toBe(479); // 480 set in the Tick, one Tick used
    expect(states[0]?.score).toBe(50);

    const second = states.findIndex((x) => x.powerUpsTaken[1] === true);
    expect(second).toBeGreaterThan(50);
    expect(states[second - 1]?.timers.frightened).toBe(480 - second); // still counting down
    expect(states[second]?.timers.frightened).toBe(479); // restarted to 480, not stacked
    expect(states[second]?.score).toBe(100);

    expect(states[second + 478]?.timers.frightened).toBe(1);
    expect(states[second + 479]?.timers.frightened).toBe(0);
    expect(states[second + 480]?.timers.frightened).toBe(0);
  });

  it("a frightened catch scores 200, costs no life, and Wolfy waits 180 Ticks in the Den before release", () => {
    const ctx = scenarioCtx([{ corridorId: "B", distance: 95 }]);
    const s = catchSetup(ctx, {}, { frightened: 400, grace: 0 });
    // Tick 2: turn back so Woody does not sit on the Den when Wolfy is released.
    const ticks: InputEvent[][] = [[], [{ type: "dir", dir: "left" }]];
    for (let i = 0; i < 179; i++) ticks.push([]);
    const run = runSim(ctx, s, ticks);
    const states = run.states;

    expect(states[0]?.score).toBe(200);
    expect(states[0]?.lives).toBe(3);
    expect(states[0]?.screen).toBe("playing");
    expect(states[0]?.monsters[0]?.pos).toEqual(J(3));
    expect(states[0]?.timers.frightened).toBe(399); // the shared timer keeps running (10.4)
    expect(states[0]?.monsters[0]?.denWait).toBe(179);
    expect(states[0]?.chain).toBe(1);

    // Held in the Den for ticks 1 to 180 (indexes 0 to 179), with no further catch or life lost.
    for (let i = 0; i < 180; i++) {
      expect(states[i]?.monsters[0]?.pos).toEqual(J(3));
      expect(states[i]?.lives).toBe(3);
      expect(states[i]?.score).toBe(200);
    }
    expect(states[179]?.monsters[0]?.denWait).toBe(0);

    // Tick 181: released.
    const released = step(states[179] as GameState, ctx, []).state;
    expect(released.monsters[0]!.pos).not.toEqual(J(3));
    expect(released.lives).toBe(3);
  });
});

describe("scenarios: live high score (18.9)", () => {
  it("the HUD high score rises in the Tick in which the score passes the stored value", () => {
    const ctx = scenarioCtx([
      { corridorId: "A", distance: 20 },
      { corridorId: "A", distance: 30 },
      { corridorId: "A", distance: 90 },
    ]);
    const s = playing(ctx, { woody: woodyOn("A", 19.5) }, { grace: 1000 }, 15);
    const run = runSim(ctx, s, 20);
    const firstPass = run.states.findIndex((x) => x.score > 15);
    expect(firstPass).toBeGreaterThan(0);

    for (let i = 0; i < run.states.length; i++) {
      const state = run.states[i] as GameState;
      expect(state.highScore).toBe(Math.max(15, state.score));
      expect(state.highScoreAtStart).toBe(15);
      if (i < firstPass) expect(run.effects[i]).toEqual([]);
    }
    expect(run.states[firstPass - 1]?.score).toBe(10);
    expect(run.states[firstPass - 1]?.highScore).toBe(15);
    expect(run.states[firstPass]?.score).toBe(20);
    expect(run.states[firstPass]?.highScore).toBe(20);
    expect(run.effects[firstPass]).toEqual([{ kind: "highScore", neighbourhoodId: "scenario-stage", value: 20 }]);
  });
});

describe("scenarios: Wolfy reaches a static target (18.11)", () => {
  it("Wolfy walks the whole Maze to a stopped Woody and catches him", () => {
    const ctx = scenarioCtx([{ corridorId: "A", distance: 50 }]);
    const s = playing(ctx, { woody: { pos: J(1), dir: 1, heading: { x: 0, y: 0 }, arrivedBy: null, trail: [] }, wolfy: wolfyAt(J(3)) });
    const { states } = runSim(ctx, s, 400);

    const caughtAt = states.findIndex((x) => x.lives < 3);
    expect(caughtAt).toBeGreaterThanOrEqual(0);
    // 200 m minus the 3 m catch radius at 0.75 m per Tick (45 m/s) is Tick 263 (index 262).
    const expected = Math.ceil((200 - DEFAULT_CONFIG.catchRadius) / WOLFY_STEP) - 1;
    expect(caughtAt).toBeGreaterThanOrEqual(expected - 1);
    expect(caughtAt).toBeLessThanOrEqual(expected + 1);
    // Until then Woody never moved.
    for (let i = 0; i < caughtAt; i++) expect(states[i]?.woody.pos).toEqual(J(1));
  });
});
