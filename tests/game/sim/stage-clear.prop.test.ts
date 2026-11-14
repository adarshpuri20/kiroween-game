// Feature: game-loop, Property 8: Stage clear and restart
// **Validates: Requirements 7.1, 7.3, 7.4, 7.5, 7.6, 7.7, 7.8, 7.10, 18.5**
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { Dir, InputEvent } from "../../../game/sim/events";
import { createRound, type GameState, type SimContext } from "../../../game/sim/state";
import type { Maze } from "../../../maze/types";
import type { Position } from "../../../planner/types";
import { gaslampAvailable, gaslampMaze, gaslampName } from "../../support/gaslamp";
import { propConfig } from "../../support/prop-config";
import { makeCtx, runSim } from "../../support/sim-run";
import { positionArb, syntheticMazeArb } from "../../support/synthetic-maze";

const CLEAR_TICKS = 180;
const dirArb: fc.Arbitrary<Dir> = fc.constantFrom<Dir>("up", "down", "left", "right");

/** Any key event, including playAgain; all of them must be ignored on stageCleared. */
const anyEventArb: fc.Arbitrary<InputEvent> = fc.oneof(
  dirArb.map((dir): InputEvent => ({ type: "dir", dir })),
  fc.constant<InputEvent>({ type: "pause" }),
  fc.constant<InputEvent>({ type: "blur" }),
  fc.constant<InputEvent>({ type: "playAgain" }),
);
const clearEventsArb = fc.array(fc.array(anyEventArb, { minLength: 0, maxLength: 3 }), {
  minLength: CLEAR_TICKS,
  maxLength: CLEAR_TICKS,
});

type Scenario = {
  maze: Maze;
  lastTreat: number;
  powerMask: boolean[];
  wolfy: Position;
  score: number;
  lives: number;
  frightened: number;
  denWait: number;
  highScore: number;
  buffered: Dir | null;
  events: InputEvent[][];
};

const scenarioFor = (maze: Maze): fc.Arbitrary<Scenario> =>
  fc.record({
    maze: fc.constant(maze),
    lastTreat: fc.integer({ min: 0, max: maze.treats.length - 1 }),
    powerMask: fc.array(fc.boolean(), { minLength: maze.powerUps.length, maxLength: maze.powerUps.length }),
    wolfy: positionArb(maze),
    score: fc.integer({ min: 0, max: 5000 }).map((n) => n * 10),
    lives: fc.integer({ min: 1, max: 3 }),
    frightened: fc.integer({ min: 0, max: 480 }),
    denWait: fc.integer({ min: 0, max: 180 }),
    highScore: fc.integer({ min: 0, max: 60000 }),
    buffered: fc.option(dirArb, { nil: null }),
    events: clearEventsArb,
  });

const scenarioArb: fc.Arbitrary<Scenario> = syntheticMazeArb
  .filter((m) => m.treats.length > 0)
  .chain(scenarioFor);

/** Playing state with every Treat but `lastTreat` eaten and Woody 0.45 m (or less) before it. */
function nearClear(ctx: SimContext, sc: Scenario): GameState {
  const base = createRound(ctx, sc.highScore);
  const treat = ctx.maze.treats[sc.lastTreat]!;
  const start = Math.max(treat.distance - 0.45, treat.distance / 2);
  return {
    ...base,
    screen: "playing",
    score: sc.score,
    lives: sc.lives,
    woody: {
      pos: { kind: "corridor", corridorId: treat.corridorId, distance: start },
      dir: 1,
      heading: { x: 1, y: 0 },
      arrivedBy: null,
      trail: [],
    },
    monsters: base.monsters.map((m, i) => (i === 0 ? { ...m, pos: sc.wolfy, denWait: sc.denWait } : m)),
    treatsEaten: ctx.maze.treats.map((_, i) => i !== sc.lastTreat),
    powerUpsTaken: sc.powerMask,
    treatsLeft: 1,
    input: sc.buffered,
    timers: { ...base.timers, countdown: 0, frightened: sc.frightened },
  };
}

function checkScenario(sc: Scenario, ctx: SimContext): void {
        const start = nearClear(ctx, sc);

        // Eating the last Treat leads to stageCleared.
        const first = runSim(ctx, start, 1).final;
        expect(first.screen).toBe("stageCleared");
        expect(first.treatsLeft).toBe(0);
        expect(first.treatsEaten.every(Boolean)).toBe(true);
        expect(first.score).toBeGreaterThanOrEqual(start.score + 10);
        expect(first.lives).toBe(sc.lives);
        expect(first.input).toBeNull();
        expect(first.timers.stageClear).toBe(CLEAR_TICKS);

        // Ticks 1..179 of the wait: nothing moves, no points, every key ignored.
        const wait = runSim(ctx, first, sc.events);
        for (let i = 0; i < CLEAR_TICKS - 1; i++) {
          const s = wait.states[i]!;
          expect(s.screen).toBe("stageCleared");
          expect(s.woody).toEqual(first.woody);
          expect(s.monsters).toEqual(first.monsters);
          expect(s.score).toBe(first.score);
          expect(s.lives).toBe(first.lives);
          expect(s.treatsEaten).toEqual(first.treatsEaten);
          expect(s.powerUpsTaken).toEqual(first.powerUpsTaken);
          expect(s.input).toBeNull();
          expect(s.timers.stageClear).toBe(CLEAR_TICKS - 1 - i);
          expect(wait.effects[i]).toEqual([]);
        }

        // Tick 180: the Stage restarts.
        const r = wait.states[CLEAR_TICKS - 1]!;
        expect(r.screen).toBe("countdown");
        expect(r.score).toBe(first.score);
        expect(r.lives).toBe(first.lives);
        expect(r.highScore).toBe(first.highScore);
        expect(r.treatsEaten).toEqual(sc.maze.treats.map(() => false));
        expect(r.powerUpsTaken).toEqual(sc.maze.powerUps.map(() => false));
        expect(r.treatsLeft).toBe(sc.maze.treats.length);
        expect(r.woody.pos).toEqual({ kind: "junction", junctionId: sc.maze.puppyStart });
        expect(r.monsters.every((m) => m.pos.kind === "junction" && m.pos.junctionId === sc.maze.den)).toBe(true);
        expect(r.timers.frightened).toBe(0);
        expect(r.monsters.every((m) => m.denWait === 0)).toBe(true);
        expect(r.input).toBeNull();
        expect(r.resetEpoch).toBe(first.resetEpoch + 1);
        expect(r.timers.countdown).toBe(180);

        // The start countdown plays: 180 Ticks later play begins with the Grace_Period.
        const after = runSim(ctx, r, 180).final;
        expect(after.screen).toBe("playing");
        expect(after.timers.grace).toBe(120);
        expect(after.score).toBe(first.score);
}

describe("Property 8: Stage clear and restart", () => {
  it("clears on the last Treat, freezes for 180 Ticks, then restarts with score and lives kept", () => {
    fc.assert(
      fc.property(scenarioArb, (sc) => {
        checkScenario(sc, makeCtx(sc.maze));
      }),
      propConfig("Property 8: Stage clear and restart"),
    );
  }, 60000);

  it.skipIf(!gaslampAvailable)(gaslampName("clears and restarts on the Gaslamp Maze"), () => {
    const ctx = makeCtx(gaslampMaze!);
    fc.assert(
      fc.property(scenarioFor(gaslampMaze!), (sc) => {
        checkScenario(sc, ctx);
      }),
      propConfig("Property 8: Stage clear and restart (Gaslamp)"),
    );
  }, 60000);
});
