import { describe, expect, it } from "vitest";
import type { Maze } from "../../../maze/types";
import { buildMazeIndex } from "../../../planner/maze-index";
import { DEFAULT_CONFIG } from "../../../game/config";
import { createRound, type GameState, type SimContext } from "../../../game/sim/state";
import {
  catchFrightenedWolfy,
  countdownNumber,
  enterStageCleared,
  finalizeHighScore,
  loseLife,
  tickCountdown,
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
    wolfy: { ...base.wolfy, pos: { kind: "corridor", corridorId: "b", distance: 20 } },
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
    const afterLife = run(180, loseLife(playing(), ctx), (x) => tickCountdown(x, ctx));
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
  it("resets positions and starts a countdown while lives remain", () => {
    const s = loseLife(
      playing({
        input: "up",
        timers: { countdown: 0, grace: 0, frightened: 50, denWait: 20, replan: 9, stageClear: 0 },
      }),
      ctx,
    );
    expect(s.lives).toBe(2);
    expect(s.screen).toBe("countdown");
    expect(s.timers.frightened).toBe(0);
    expect(s.timers.denWait).toBe(0);
    expect(s.input).toBeNull();
    expect(s.woody.pos).toEqual({ kind: "junction", junctionId: 1 });
    expect(s.wolfy.pos).toEqual({ kind: "junction", junctionId: 3 });
    expect(s.resetEpoch).toBe(1);
  });

  it("three lost lives lead to gameOver", () => {
    let s = createRound(ctx, 0);
    s = loseLife({ ...s, screen: "playing" }, ctx);
    expect(s.screen).toBe("countdown");
    s = loseLife({ ...s, screen: "playing" }, ctx);
    expect(s.screen).toBe("countdown");
    s = loseLife({ ...s, screen: "playing" }, ctx);
    expect(s.lives).toBe(0);
    expect(s.screen).toBe("gameOver");
  });

  it("keeps score and Treats", () => {
    const s = loseLife(playing({ score: 70, treatsEaten: [true, false], treatsLeft: 1 }), ctx);
    expect(s.score).toBe(70);
    expect(s.treatsEaten).toEqual([true, false]);
  });
});

describe("frightened catch", () => {
  it("adds 200, sends Wolfy to the Den and starts the 180 Tick den wait", () => {
    const before = playing({
      score: 30,
      timers: { countdown: 0, grace: 0, frightened: 300, denWait: 0, replan: 10, stageClear: 0 },
    });
    const s = catchFrightenedWolfy(before, ctx);
    expect(s.score).toBe(230);
    expect(s.lives).toBe(3);
    expect(s.screen).toBe("playing");
    expect(s.wolfy.pos).toEqual({ kind: "junction", junctionId: 3 });
    expect(s.wolfy.plan).toEqual([]);
    expect(s.timers.frightened).toBe(0);
    expect(s.timers.denWait).toBe(180);
    expect(before.score).toBe(30);
  });
});

describe("playing timers", () => {
  it("counts down and clamps at 0", () => {
    const t = tickPlayingTimers({ countdown: 0, grace: 1, frightened: 0, denWait: 0, replan: 0, stageClear: 0 });
    expect(t).toMatchObject({ grace: 0, frightened: 0, denWait: 0, replan: 0 });
  });

  it("keeps frightened counting during den wait and releases frightened when it still runs", () => {
    let t = { countdown: 0, grace: 0, frightened: 300, denWait: 180, replan: 40, stageClear: 0 };
    t = run(179, t, tickPlayingTimers);
    expect(t.denWait).toBe(1);
    expect(t.frightened).toBe(121);
    t = tickPlayingTimers(t);
    expect(t.denWait).toBe(0);
    expect(t.frightened).toBe(120);
    expect(t.replan).toBe(0);
  });

  it("releases in normal mode when frightened ran out during den wait", () => {
    let t = { countdown: 0, grace: 0, frightened: 100, denWait: 180, replan: 40, stageClear: 0 };
    t = run(180, t, tickPlayingTimers);
    expect(t.denWait).toBe(0);
    expect(t.frightened).toBe(0);
  });

  it("forces a replan when frightened ends", () => {
    const t = tickPlayingTimers({ countdown: 0, grace: 0, frightened: 1, denWait: 0, replan: 30, stageClear: 0 });
    expect(t.frightened).toBe(0);
    expect(t.replan).toBe(0);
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
