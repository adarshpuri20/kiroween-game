import { describe, expect, it } from "vitest";
import type { Maze } from "../../../maze/types";
import { buildMazeIndex } from "../../../planner/maze-index";
import { DEFAULT_CONFIG } from "../../../game/config";
import { createRound, resetPositions, type GameState, type SimContext } from "../../../game/sim/state";
import {
  countdownNumber,
  enterStageCleared,
  finalizeHighScore,
  loseLife,
  tickCountdown,
  tickDeathBeat,
  tickDenWaits,
  tickPlayingTimers,
  tickStageClear,
} from "../../../game/sim/screens";

function handMaze(): Maze {
  return {
    generatorVersion: "test",
    attribution: "© OpenStreetMap contributors",
    neighbourhoodId: "test-hood",
    seed: 0,
    bbox: { south: 0, west: 0, north: 1, east: 1 },
    origin: { lat: 0.5, lon: 0.5 },
    junctions: [
      { id: 1, x: 0, y: 0 },
      { id: 2, x: 40, y: 0 },
      { id: 3, x: 40, y: 40 },
    ],
    corridors: [
      { id: "a", from: 1, to: 2, length: 40, polyline: [[0, 0], [40, 0]] },
      { id: "b", from: 2, to: 3, length: 40, polyline: [[40, 0], [40, 40]] },
    ],
    treats: [
      { corridorId: "a", distance: 12 },
      { corridorId: "b", distance: 12 },
    ],
    powerUps: [{ junctionId: 3 }],
    puppyStart: 1,
    den: 3,
  };
}

const maze = handMaze();
const ctx: SimContext = { maze, index: buildMazeIndex(maze), config: DEFAULT_CONFIG };

function playing(over: Partial<GameState> = {}): GameState {
  const base = createRound(ctx, 0);
  return {
    ...base,
    screen: "playing",
    woody: { ...base.woody, pos: { kind: "corridor", corridorId: "a", distance: 20 } },
    monsters: base.monsters.map((m, i) =>
      i === 0 ? { ...m, released: true, pos: { kind: "corridor" as const, corridorId: "b", distance: 20 } } : m,
    ),
    ...over,
  };
}

function run<T>(n: number, start: T, f: (s: T) => T): T {
  let s = start;
  for (let i = 0; i < n; i++) s = f(s);
  return s;
}

describe("countdown", () => {
  it("shows 3, 2, 1 for 60 Ticks each", () => {
    let s = createRound(ctx, 0);
    const seen: number[] = [];
    for (let i = 0; i < 180; i++) {
      seen.push(countdownNumber(s, ctx));
      s = tickCountdown(s, ctx);
    }
    expect(seen.slice(0, 60).every((n) => n === 3)).toBe(true);
    expect(seen.slice(60, 120).every((n) => n === 2)).toBe(true);
    expect(seen.slice(120).every((n) => n === 1)).toBe(true);
    expect(s.screen).toBe("playing");
  });

  it("stays in countdown until the 180th Tick", () => {
    const s = run(179, createRound(ctx, 0), (x) => tickCountdown(x, ctx));
    expect(s.screen).toBe("countdown");
    expect(s.timers.grace).toBe(0);
  });

  it("starts the 120 Tick grace after every countdown", () => {
    const first = run(180, createRound(ctx, 0), (x) => tickCountdown(x, ctx));
    expect(first.timers.grace).toBe(120);
    const afterLife = run(180, resetPositions(loseLife(playing(), ctx), ctx), (x) => tickCountdown(x, ctx));
    expect(afterLife.screen).toBe("playing");
    expect(afterLife.timers.grace).toBe(120);
    const afterClear = run(
      180,
      run(180, enterStageCleared(playing({ treatsLeft: 0 }), ctx), (x) => tickStageClear(x, ctx)),
      (x) => tickCountdown(x, ctx),
    );
    expect(afterClear.screen).toBe("playing");
    expect(afterClear.timers.grace).toBe(120);
  });

  it("keeps the latest buffered direction when play starts", () => {
    const s: GameState = { ...createRound(ctx, 0), input: "left" };
    expect(run(180, s, (x) => tickCountdown(x, ctx)).input).toBe("left");
  });

  it("reports 0 outside the countdown", () => {
    expect(countdownNumber(playing(), ctx)).toBe(0);
  });
});

describe("stage clear", () => {
  it("waits 180 Ticks then restarts the Stage into a countdown", () => {
    const eaten = playing({ treatsEaten: [true, true], powerUpsTaken: [true], treatsLeft: 0, score: 90, lives: 2 });
    let s = enterStageCleared(eaten, ctx);
    expect(s.screen).toBe("stageCleared");
    expect(s.timers.stageClear).toBe(180);
    s = run(179, s, (x) => tickStageClear(x, ctx));
    expect(s.screen).toBe("stageCleared");
    s = tickStageClear(s, ctx);
    expect(s.screen).toBe("countdown");
    expect(s.timers.countdown).toBe(180);
    expect(s.treatsLeft).toBe(2);
    expect(s.treatsEaten).toEqual([false, false]);
    expect(s.score).toBe(90);
    expect(s.lives).toBe(2);
  });
});

describe("life loss", () => {
  it("enters the death beat with positions frozen while lives remain", () => {
    const before = playing({
      input: "up",
      chain: 2,
      timers: { countdown: 0, grace: 0, frightened: 50, stageClear: 0, deathBeat: 0 },
    });
    const s = loseLife(before, ctx);
    expect(s.lives).toBe(2);
    expect(s.screen).toBe("deathBeat");
    expect(s.timers.deathBeat).toBe(60);
    expect(s.timers.frightened).toBe(0);
    expect(s.input).toBeNull();
    expect(s.woody).toEqual(before.woody);
    expect(s.monsters).toEqual(before.monsters);
    expect(s.resetEpoch).toBe(before.resetEpoch);
  });

  it("the beat ends in a reset with a 120 Tick countdown", () => {
    const s = run(60, loseLife(playing({ chain: 2 }), ctx), (x) => tickDeathBeat(x, ctx));
    expect(s.screen).toBe("countdown");
    expect(s.timers.countdown).toBe(120);
    expect(s.timers.deathBeat).toBe(0);
    expect(s.chain).toBe(0);
    expect(s.woody.pos).toEqual({ kind: "junction", junctionId: 1 });
    expect(s.monsters.every((m) => m.denWait === 0 && !m.released)).toBe(true);
    expect(s.monsters.every((m) => m.pos.kind === "junction" && m.pos.junctionId === 3)).toBe(true);
    expect(s.resetEpoch).toBe(1);
    const mid = run(59, loseLife(playing(), ctx), (x) => tickDeathBeat(x, ctx));
    expect(mid.screen).toBe("deathBeat");
    expect(mid.timers.deathBeat).toBe(1);
  });

  it("three lost lives lead to gameOver after the last beat", () => {
    let s = createRound(ctx, 0);
    for (const lives of [2, 1]) {
      s = run(60, loseLife({ ...s, screen: "playing" }, ctx), (x) => tickDeathBeat(x, ctx));
      expect(s.screen).toBe("countdown");
      expect(s.lives).toBe(lives);
    }
    s = loseLife({ ...s, screen: "playing" }, ctx);
    expect(s.lives).toBe(0);
    expect(s.screen).toBe("deathBeat");
    expect(run(59, s, (x) => tickDeathBeat(x, ctx)).screen).toBe("deathBeat");
    expect(run(60, s, (x) => tickDeathBeat(x, ctx)).screen).toBe("gameOver");
  });

  it("tickDeathBeat leaves other screens alone", () => {
    const s = playing();
    expect(tickDeathBeat(s, ctx)).toBe(s);
  });

  it("keeps score and Treats", () => {
    const s = loseLife(playing({ score: 70, treatsEaten: [true, false], treatsLeft: 1 }), ctx);
    expect(s.score).toBe(70);
    expect(s.treatsEaten).toEqual([true, false]);
  });
});

// Frightened catches and the Catch_Chain are tested in tests/game/sim/catches.test.ts.

describe("playing timers", () => {
  it("counts down and clamps at 0", () => {
    const t = tickPlayingTimers({ countdown: 0, grace: 1, frightened: 0, stageClear: 0, deathBeat: 0 });
    expect(t).toMatchObject({ grace: 0, frightened: 0 });
  });

  it("keeps frightened counting while a monster's den wait counts down", () => {
    let t = { countdown: 0, grace: 0, frightened: 300, stageClear: 0, deathBeat: 0 };
    let m = playing().monsters.map((x, i) => (i === 0 ? { ...x, denWait: 180 } : x));
    for (let i = 0; i < 179; i++) {
      t = tickPlayingTimers(t);
      m = tickDenWaits(m).slice();
    }
    expect(m[0]!.denWait).toBe(1);
    expect(t.frightened).toBe(121);
    t = tickPlayingTimers(t);
    m = tickDenWaits(m).slice();
    expect(m[0]!.denWait).toBe(0);
    expect(t.frightened).toBe(120);
    expect(m[1]!.denWait).toBe(0);
  });

  it("clamps frightened at 0", () => {
    const t = run(150, { countdown: 0, grace: 0, frightened: 100, stageClear: 0, deathBeat: 0 }, tickPlayingTimers);
    expect(t.frightened).toBe(0);
  });
});

describe("finalizeHighScore", () => {
  it("emits an Effect when the score passes the high score", () => {
    const s = playing({ score: 60, highScore: 50 });
    const r = finalizeHighScore(s, ctx);
    expect(r.state.highScore).toBe(60);
    expect(r.effects).toEqual([{ kind: "highScore", neighbourhoodId: "test-hood", value: 60 }]);
    expect(s.highScore).toBe(50);
  });

  it("emits nothing when the score is not higher", () => {
    const s = playing({ score: 50, highScore: 50 });
    const r = finalizeHighScore(s, ctx);
    expect(r.state).toBe(s);
    expect(r.effects).toEqual([]);
  });
});
