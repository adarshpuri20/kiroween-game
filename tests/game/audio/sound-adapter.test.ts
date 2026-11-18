// Requirement 10.1: the adapter emits the right sound event for each sim transition (real sim steps on a hand-built
// maze), and the monster-near sting is throttled and fades with the tension.
// **Validates: Requirements 10.1**
import { describe, expect, it } from "vitest";
import type { SoundEvent, SoundOutput } from "../../../game/audio/audio-engine";
import {
  createSoundAdapter, soundEventsFor, STING_FAST_TICKS, STING_MIN_TENSION, stingInterval,
} from "../../../game/audio/sound-adapter";
import { DEFAULT_CONFIG } from "../../../game/config";
import { step } from "../../../game/sim/step";
import { createRound, type GameState, type SimContext } from "../../../game/sim/state";
import type { Maze } from "../../../maze/types";
import { buildMazeIndex } from "../../../planner/maze-index";

const maze: Maze = {
  generatorVersion: "test",
  attribution: "© OpenStreetMap contributors",
  neighbourhoodId: "test-hood",
  seed: 0,
  bbox: { south: 0, west: 0, north: 1, east: 1 },
  origin: { lat: 0.5, lon: 0.5 },
  junctions: [{ id: 1, x: 0, y: 0 }, { id: 2, x: 40, y: 0 }, { id: 3, x: 40, y: 40 }],
  corridors: [
    { id: "a", from: 1, to: 2, length: 40, polyline: [[0, 0], [40, 0]] },
    { id: "b", from: 2, to: 3, length: 40, polyline: [[40, 0], [40, 40]] },
  ],
  treats: [{ corridorId: "a", distance: 12 }, { corridorId: "b", distance: 12 }],
  powerUps: [{ junctionId: 3 }],
  puppyStart: 1,
  den: 3,
};
const ctx: SimContext = { maze, index: buildMazeIndex(maze), config: DEFAULT_CONFIG };

function playing(over: Partial<GameState> = {}): GameState {
  const base = createRound(ctx, 0);
  return {
    ...base,
    screen: "playing",
    woody: { ...base.woody, pos: { kind: "corridor", corridorId: "a", distance: 11 }, heading: { x: 1, y: 0 } },
    ...over,
  };
}

/** Runs real sim steps and collects every sound event the adapter's pure mapping returns. */
function eventsOver(start: GameState, ticks: number): SoundEvent[] {
  const out: SoundEvent[] = [];
  let s = start;
  for (let i = 0; i < ticks; i++) {
    const r = step(s, ctx, []);
    out.push(...soundEventsFor(s, r.state, r.effects));
    s = r.state;
  }
  return out;
}

const withMonster = (s: GameState, over: Partial<GameState["monsters"][number]>, at: GameState["woody"]["pos"]): GameState => ({
  ...s,
  monsters: s.monsters.map((m, i) => (i === 0 ? { ...m, released: true, pos: at, ...over } : m)),
});

describe("soundEventsFor on real sim steps", () => {
  it("treat pickup", () => {
    const e = eventsOver(playing(), 120);
    expect(e).toContain("treatPickup");
    expect(e).not.toContain("stageClear");
  });

  it("power-up pickup together with entering frightened", () => {
    // The den is the power-up junction, so the grace timer keeps the monsters held until Woody has taken it.
    const s = playing({
      woody: { ...playing().woody, pos: { kind: "corridor", corridorId: "b", distance: 38 }, heading: { x: 0, y: 1 } },
      timers: { ...playing().timers, grace: 1000 },
    });
    const e = eventsOver(s, 120);
    expect(e).toContain("powerPickup");
    expect(e).toContain("frightened");
    expect(e).not.toContain("treatPickup");
  });

  it("catch (death) when a normal monster reaches Woody", () => {
    const at = { kind: "corridor", corridorId: "a", distance: 11 } as const;
    const e = eventsOver(withMonster(playing(), {}, at), 5);
    expect(e).toEqual(["catch"]);
  });

  it("eating a monster on the catch Effect", () => {
    const at = { kind: "corridor", corridorId: "a", distance: 11 } as const;
    const s = withMonster(playing({ timers: { ...playing().timers, frightened: 300 } }), { mode: "frightened" }, at);
    const e = eventsOver(s, 5);
    expect(e).toContain("eatMonster");
    expect(e).not.toContain("catch");
  });

  it("stage clear when the last treat is eaten", () => {
    const base = playing();
    const s = {
      ...base,
      treatsEaten: [true, false],
      treatsLeft: 1,
      woody: { ...base.woody, pos: { kind: "corridor", corridorId: "b", distance: 11 } as const, heading: { x: 0, y: 1 } },
    };
    const e = eventsOver(s, 60);
    expect(e).toContain("treatPickup");
    expect(e).toContain("stageClear");
  });

  it("game over after the last life is lost", () => {
    const at = { kind: "corridor", corridorId: "a", distance: 11 } as const;
    const e = eventsOver(withMonster(playing({ lives: 1 }), {}, at), 600);
    expect(e).toContain("catch");
    expect(e).toContain("gameOver");
  });

  it("emits nothing when nothing happens", () => {
    const s = playing({ woody: { ...playing().woody, pos: { kind: "corridor", corridorId: "a", distance: 30 } } });
    const r = step(s, ctx, []);
    expect(soundEventsFor(s, r.state, r.effects)).toEqual([]);
  });
});

type Play = { event: SoundEvent; intensity: number | undefined };
function fakeOutput(muted = false): SoundOutput & { plays: Play[] } {
  const plays: Play[] = [];
  return {
    plays,
    play: (event, intensity) => void plays.push({ event, intensity }),
    setMute: () => undefined,
    setVolume: () => undefined,
    isMuted: () => muted,
    getVolume: () => 1,
  };
}

describe("monster-near sting", () => {
  const tickState = (tick: number): GameState => ({ ...playing(), tick });

  it("is throttled: at most one sting per interval, never every tick", () => {
    const out = fakeOutput();
    const adapter = createSoundAdapter({ output: out, tension: () => 0.8 });
    const stingAt: number[] = [];
    for (let t = 1; t <= 600; t++) {
      const before = out.plays.length;
      adapter.onTick(tickState(t - 1), tickState(t), [], ctx.index);
      if (out.plays.length > before) stingAt.push(t);
    }
    expect(stingAt.length).toBeGreaterThan(5);
    expect(stingAt.length).toBeLessThan(600 / STING_FAST_TICKS + 1);
    for (let i = 1; i < stingAt.length; i++) expect(stingAt[i]! - stingAt[i - 1]!).toBe(stingInterval(0.8));
    expect(out.plays.every((p) => p.event === "monsterNear")).toBe(true);
  });

  it("fades with the tension: the voice level follows it and nothing plays below the threshold", () => {
    const out = fakeOutput();
    let tension = 1;
    const adapter = createSoundAdapter({ output: out, tension: () => tension });
    const run = (from: number, to: number): void => {
      for (let t = from; t <= to; t++) adapter.onTick(tickState(t - 1), tickState(t), [], ctx.index);
    };
    run(1, 1);
    tension = 0.5;
    run(2, 100);
    tension = STING_MIN_TENSION / 2;
    const before = out.plays.length;
    run(101, 400);
    expect(out.plays.slice(0, 2).map((p) => p.intensity)).toEqual([1, 0.5]);
    expect(out.plays.length).toBe(before);
    expect(stingInterval(0)).toBeGreaterThan(stingInterval(1));
  });

  it("does not compute the distance while muted, and stays silent outside the playing screen", () => {
    let calls = 0;
    const muted = fakeOutput(true);
    createSoundAdapter({ output: muted, tension: () => (calls++, 1) }).onTick(tickState(0), tickState(1), [], ctx.index);
    expect(calls).toBe(0);
    expect(muted.plays).toEqual([]);

    const out = fakeOutput();
    createSoundAdapter({ output: out, tension: () => (calls++, 1) }).onTick(
      tickState(0), { ...tickState(1), screen: "paused" }, [], ctx.index,
    );
    expect(calls).toBe(0);
    expect(out.plays).toEqual([]);
  });

  it("starts again after a new round restarts the tick count", () => {
    const out = fakeOutput();
    const adapter = createSoundAdapter({ output: out, tension: () => 1 });
    adapter.onTick(tickState(499), tickState(500), [], ctx.index);
    adapter.onTick(tickState(0), tickState(1), [], ctx.index);
    expect(out.plays).toHaveLength(2);
  });

  it("uses the real path-distance tension: a monster 5 m away stings loudly, a held monster does not", () => {
    const near = withMonster(playing({ tick: 10 }), {}, { kind: "corridor", corridorId: "a", distance: 16 });
    const out = fakeOutput();
    createSoundAdapter({ output: out }).onTick(near, near, [], ctx.index);
    expect(out.plays).toHaveLength(1);
    expect(out.plays[0]!.intensity!).toBeGreaterThan(0.9);

    const held = fakeOutput();
    const calm = playing({ tick: 10 });
    createSoundAdapter({ output: held }).onTick(calm, calm, [], ctx.index);
    expect(held.plays).toEqual([]);
  });
});
