import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG } from "../../../game/config";
import {
  createFrameMeter,
  createGameLoop,
  isFpsMeterEnabled,
  percentile95,
  type FrameStats,
  type Scheduler,
} from "../../../game/loop/game-loop";
import type { InputEvent } from "../../../game/sim/events";
import { createRound, type GameState, type SimContext } from "../../../game/sim/state";
import type { Maze } from "../../../maze/types";
import { buildMazeIndex } from "../../../planner/maze-index";

// J1(0,0) -A(100)- J2(100,0) -B(100)- J3(200,0). Start J1, Den J3. One Treat on A at 20 m.
const maze: Maze = {
  generatorVersion: "test",
  attribution: "test",
  neighbourhoodId: "test-stage",
  seed: 0,
  bbox: { south: 0, west: 0, north: 1, east: 1 },
  origin: { lat: 0, lon: 0 },
  junctions: [
    { id: 1, x: 0, y: 0 },
    { id: 2, x: 100, y: 0 },
    { id: 3, x: 200, y: 0 },
  ],
  corridors: [
    { id: "A", from: 1, to: 2, length: 100, polyline: [[0, 0], [100, 0]] },
    { id: "B", from: 2, to: 3, length: 100, polyline: [[100, 0], [200, 0]] },
  ],
  treats: [
    { corridorId: "A", distance: 20 },
    { corridorId: "B", distance: 90 },
  ],
  powerUps: [],
  puppyStart: 1,
  den: 3,
};
const ctx: SimContext = { maze, index: buildMazeIndex(maze), config: DEFAULT_CONFIG };
const DT = 1000 / 60;

function playing(): GameState {
  const base = createRound(ctx, 0);
  return {
    ...base,
    screen: "playing",
    woody: { ...base.woody, pos: { kind: "corridor", corridorId: "A", distance: 19.5 }, dir: 1 },
    timers: { ...base.timers, countdown: 0, grace: 120 },
  };
}

function fakeScheduler() {
  let callback: ((t: number) => void) | null = null;
  let next = 1;
  const scheduler: Scheduler = {
    request(cb) {
      callback = cb;
      return next++;
    },
    cancel() {
      callback = null;
    },
  };
  return {
    scheduler,
    frame(ts: number) {
      const cb = callback;
      callback = null;
      if (cb) cb(ts);
    },
    pending: () => callback !== null,
  };
}

type Draw = { prev: GameState; state: GameState; alpha: number };

function setup(initial: GameState, queue: InputEvent[] = []) {
  const sched = fakeScheduler();
  const writes: { id: string; value: number }[] = [];
  const draws: Draw[] = [];
  const stats: FrameStats[] = [];
  const loop = createGameLoop({
    ctx,
    initial,
    scheduler: sched.scheduler,
    store: { write: (id, value) => void writes.push({ id, value }) },
    drain: () => queue.splice(0, queue.length),
    draw: (prev, state, alpha) => void draws.push({ prev, state, alpha }),
    onFrameStats: (s) => void stats.push(s),
  });
  return { sched, writes, draws, stats, loop, queue };
}

describe("game loop", () => {
  it("draws exactly once per frame, including frames with no Tick", () => {
    const t = setup(playing());
    t.loop.start();
    t.sched.frame(0);
    t.sched.frame(5);
    t.sched.frame(5 + DT * 3);
    expect(t.draws).toHaveLength(3);
  });

  it("runs one Tick per tick-length of time and passes alpha = acc / dtMs", () => {
    const t = setup(playing());
    t.loop.start();
    t.sched.frame(0);
    t.sched.frame(DT * 1.5);
    expect(t.loop.getState().tick).toBe(1);
    expect(t.draws[1]?.alpha).toBeCloseTo(0.5, 6);
    expect(t.draws[1]?.prev.tick).toBe(0);
    expect(t.draws[1]?.state.tick).toBe(1);
  });

  it("clamps a long frame so a hidden tab causes no burst", () => {
    const t = setup(playing());
    t.loop.start();
    t.sched.frame(0);
    t.sched.frame(60_000);
    expect(t.loop.getState().tick).toBe(15);
  });

  it("sends each highScore Effect to the store", () => {
    const t = setup(playing());
    t.loop.start();
    t.sched.frame(0);
    t.sched.frame(DT);
    expect(t.writes).toEqual([{ id: "test-stage", value: 10 }]);
    expect(t.loop.getState().highScore).toBe(10);
  });

  it("gives queued events to the first Tick only", () => {
    const t = setup(playing(), [{ type: "pause" }]);
    t.loop.start();
    t.sched.frame(0);
    t.sched.frame(DT * 3);
    // Pause lands on Tick 1; later Ticks of the same frame do nothing.
    expect(t.loop.getState().screen).toBe("paused");
    expect(t.loop.getState().tick).toBe(0);
  });

  it("keeps events for the next frame when no Tick runs", () => {
    const t = setup(playing(), [{ type: "pause" }]);
    t.loop.start();
    t.sched.frame(0);
    expect(t.loop.getState().screen).toBe("playing");
    t.sched.frame(DT);
    expect(t.loop.getState().screen).toBe("paused");
  });

  it("does not step while paused and still draws and resumes", () => {
    const t = setup({ ...playing(), screen: "paused" });
    const before = t.loop.getState();
    t.loop.start();
    t.sched.frame(0);
    t.sched.frame(10_000);
    expect(t.loop.getState()).toBe(before);
    expect(t.draws).toHaveLength(2);
    t.queue.push({ type: "pause" });
    t.sched.frame(10_016);
    expect(t.loop.getState().screen).toBe("playing");
    expect(t.loop.getState().tick).toBe(before.tick);
    expect(t.writes).toEqual([]);
    t.sched.frame(10_016 + DT);
    expect(t.loop.getState().tick).toBe(before.tick + 1);
  });

  it("stop cancels the schedule", () => {
    const t = setup(playing());
    t.loop.start();
    t.loop.stop();
    expect(t.sched.pending()).toBe(false);
  });
});

describe("frame meter", () => {
  it("is off unless fps=1 is in the query", () => {
    expect(isFpsMeterEnabled("")).toBe(false);
    expect(isFpsMeterEnabled("?fps=0")).toBe(false);
    expect(isFpsMeterEnabled("?fps=1")).toBe(true);
    expect(isFpsMeterEnabled("?a=b&fps=1")).toBe(true);
  });

  it("reports average and worst of the last 120 frames", () => {
    const m = createFrameMeter();
    expect(m.record(0)).toBeNull();
    let ts = 0;
    let s = null as ReturnType<typeof m.record>;
    ts += 100;
    s = m.record(ts);
    expect(s?.worstMs).toBe(100);
    for (let i = 0; i < 130; i++) {
      ts += 10;
      s = m.record(ts);
    }
    expect(s).toEqual({ averageMs: 10, worstMs: 10, p95Ms: 10, frames: 120 });
  });

  it("p95 uses nearest rank on a known sequence and refreshes every 30 frames", () => {
    expect(percentile95([5])).toBe(5);
    expect(percentile95(Array.from({ length: 100 }, (_, i) => i + 1))).toBe(95);
    const m = createFrameMeter();
    m.record(0);
    let ts = 0;
    let s = null as ReturnType<typeof m.record>;
    for (let i = 0; i < 29; i++) {
      ts += 10;
      s = m.record(ts);
    }
    expect(s?.p95Ms).toBe(10);
    ts += 50;
    s = m.record(ts); // 30th stats frame: not refreshed yet
    expect(s?.p95Ms).toBe(10);
    ts += 10;
    s = m.record(ts); // 31st: refreshed, 31 frames, rank 30 is 10
    expect(s?.p95Ms).toBe(10);
    expect(s?.worstMs).toBe(50);
  });

  it("p95 of a short window with one slow frame", () => {
    const m = createFrameMeter();
    m.record(0);
    const s = m.record(100);
    expect(s?.p95Ms).toBe(100);
  });

  it("calls no meter callback without one, and sim output is unchanged with it", () => {
    const withMeter = setup(playing());
    const sched = fakeScheduler();
    const bareDraws: Draw[] = [];
    const bare = createGameLoop({
      ctx,
      initial: playing(),
      scheduler: sched.scheduler,
      store: { write: () => undefined },
      drain: () => [],
      draw: (prev, state, alpha) => void bareDraws.push({ prev, state, alpha }),
    });
    withMeter.loop.start();
    bare.start();
    for (let t = 0; t <= 400; t += 16) {
      withMeter.sched.frame(t);
      sched.frame(t);
    }
    expect(withMeter.stats.length).toBeGreaterThan(0);
    expect(withMeter.loop.getState()).toEqual(bare.getState());
    expect(withMeter.draws).toEqual(bareDraws);
  });

  it("loop reports stats only when a callback is given", () => {
    const t = setup(playing());
    t.loop.start();
    t.sched.frame(0);
    t.sched.frame(16);
    expect(t.stats).toHaveLength(1);
  });
});
