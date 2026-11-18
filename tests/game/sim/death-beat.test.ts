// characters-feel-world task 3.5: the death beat in the Simulation (Requirement 7).
import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG } from "../../../game/config";
import { createRound, type GameState, type SimContext } from "../../../game/sim/state";
import { step } from "../../../game/sim/step";
import type { Maze } from "../../../maze/types";
import { buildMazeIndex } from "../../../planner/maze-index";

const maze: Maze = {
  generatorVersion: "test",
  attribution: "© OpenStreetMap contributors",
  neighbourhoodId: "beat-hood",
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
const ctx: SimContext = { maze, index: buildMazeIndex(maze), config: DEFAULT_CONFIG };

/** Woody stopped at Junction 2 with Wolfy on him: the next Tick is a catch. */
function caught(lives: number): GameState {
  const base = createRound(ctx, 0);
  return {
    ...base,
    screen: "playing",
    lives,
    woody: { ...base.woody, pos: { kind: "junction", junctionId: 2 } },
    monsters: base.monsters.map((m, i) =>
      i === 0 ? { ...m, pos: { kind: "junction" as const, junctionId: 2 }, released: true } : m,
    ),
    timers: { ...base.timers, countdown: 0, grace: 0, frightened: 0 },
  };
}

/** Steps after the catch Tick until `screen` is reached. */
function ticksUntil(start: GameState, screen: GameState["screen"]): number {
  let s = step(start, ctx, []).state;
  let n = 0;
  while (s.screen !== screen && n < 5000) {
    s = step(s, ctx, []).state;
    n++;
  }
  return n;
}

describe("death beat through step()", () => {
  it("a catch enters deathBeat on any life, last life included (7.5)", () => {
    expect(step(caught(3), ctx, []).state.screen).toBe("deathBeat");
    const last = step(caught(1), ctx, []).state;
    expect(last.screen).toBe("deathBeat");
    expect(last.lives).toBe(0);
  });

  it("catch to control is 180 Ticks, the same as before the beat existed (baseline 180)", () => {
    expect(ticksUntil(caught(3), "playing")).toBe(180);
  });

  it("catch to gameOver on the last life is the beat length, 60 Ticks (baseline 0)", () => {
    expect(ticksUntil(caught(1), "gameOver")).toBe(60);
  });

  it("holds the world: input, pause and blur do nothing and nothing moves", () => {
    const start = step(caught(3), ctx, []).state;
    const next = step(start, ctx, [
      { type: "dir", dir: "up" },
      { type: "pause" },
      { type: "blur" },
    ]).state;
    expect(next.screen).toBe("deathBeat");
    expect(next.input).toBeNull();
    expect(next.woody).toEqual(start.woody);
    expect(next.monsters).toEqual(start.monsters);
    expect(next.beat).toEqual(start.beat);
    expect(next.timers).toEqual({ ...start.timers, deathBeat: start.timers.deathBeat - 1 });
    expect(next.tick).toBe(start.tick + 1);
  });

  it("the beat is no longer than the countdown", () => {
    const { countdownStep, countdownSteps, deathBeat } = DEFAULT_CONFIG.seconds;
    expect(deathBeat).toBeLessThanOrEqual(countdownStep * countdownSteps);
  });
});
