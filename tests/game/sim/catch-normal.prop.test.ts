// Feature: game-loop, Property 10: Normal catch costs one life and resets
// **Validates: Requirements 11.2, 11.3, 11.5, 11.6, 11.7, 11.8, 11.10, 11.11, 11.13, 11.14, 18.6**
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { createRound, type GameState, type SimContext } from "../../../game/sim/state";
import type { Maze } from "../../../maze/types";
import { propConfig } from "../../support/prop-config";
import { makeCtx, runSim } from "../../support/sim-run";
import { syntheticMazeArb } from "../../support/synthetic-maze";

const COUNTDOWN_TICKS = 180;
const GRACE_TICKS = 120;
const BEAT_TICKS = 60; // seconds.deathBeat 1.0 at 60 Ticks per second

type Scenario = {
  maze: Maze;
  corridorPick: number;
  woodyFrac: number; // 0..1000, where Woody stands inside [2, L - 2]
  wolfyOffset: number; // -1000..1000 thousandths of a metre (within 1 m of Woody)
  woodyDir: 1 | -1;
  score: number;
  lives: number;
  highScore: number;
  eatenMask: boolean[];
  powerMask: boolean[];
  buffered: "up" | "down" | "left" | "right" | null;
  graceLeft: number;
  denWaitLeft: number;
  frightenedLeft: number;
};

const scenarioArb: fc.Arbitrary<Scenario> = syntheticMazeArb
  .filter((m) => m.treats.length >= 3 && m.corridors.some((c) => c.length >= 6))
  .chain((maze) =>
    fc.record({
      maze: fc.constant(maze),
      corridorPick: fc.nat(),
      woodyFrac: fc.integer({ min: 0, max: 1000 }),
      wolfyOffset: fc.integer({ min: -1000, max: 1000 }),
      woodyDir: fc.constantFrom<1 | -1>(1, -1),
      score: fc.integer({ min: 0, max: 5000 }).map((n) => n * 10),
      lives: fc.integer({ min: 1, max: 3 }),
      highScore: fc.integer({ min: 0, max: 60000 }),
      // Keep at least two Treats uneaten so the stage cannot clear in this Tick.
      eatenMask: fc.array(fc.boolean(), { minLength: maze.treats.length, maxLength: maze.treats.length }),
      powerMask: fc.array(fc.boolean(), { minLength: maze.powerUps.length, maxLength: maze.powerUps.length }),
      buffered: fc.option(fc.constantFrom("up", "down", "left", "right"), { nil: null }),
      graceLeft: fc.integer({ min: 1, max: GRACE_TICKS }),
      denWaitLeft: fc.integer({ min: 1, max: 180 }),
      frightenedLeft: fc.integer({ min: 1, max: 480 }),
    }),
  );

/**
 * Woody stands inside a Corridor, at least 2 m from both ends (so he reaches no Junction and no
 * Power_Up this Tick) and Wolfy stands on the same Corridor within 1 m of him. After one Tick the
 * gap is at most 1 + 0.83 + 0.75 m (one Tick of Woody and of Wolfy at the configured speeds), inside the 3 m catch radius.
 */
function catchState(ctx: SimContext, sc: Scenario, timers: Partial<GameState["timers"]>, denWait = 0): GameState {
  const base = createRound(ctx, sc.highScore);
  const corridors = ctx.maze.corridors.filter((c) => c.length >= 6);
  const corridor = corridors[sc.corridorPick % corridors.length]!;
  const woodyAt = 2 + ((corridor.length - 4) * sc.woodyFrac) / 1000;
  const wolfyAt = Math.min(corridor.length - 1, Math.max(1, woodyAt + sc.wolfyOffset / 1000));
  const eaten = sc.eatenMask.map((e, i) => (i < 2 ? false : e)); // two Treats always remain
  return {
    ...base,
    screen: "playing",
    score: sc.score,
    lives: sc.lives,
    woody: {
      pos: { kind: "corridor", corridorId: corridor.id, distance: woodyAt },
      dir: sc.woodyDir,
      heading: { x: 1, y: 0 },
      arrivedBy: null,
      trail: [],
    },
    monsters: base.monsters.map((m, i) =>
      i === 0
        ? { ...m, denWait, mode: (timers.frightened ?? 0) > 0 ? ("frightened" as const) : ("normal" as const), released: denWait === 0 && !((timers.grace ?? 0) > 0), pos: { kind: "corridor" as const, corridorId: corridor.id, distance: wolfyAt } }
        : m,
    ),
    treatsEaten: eaten,
    powerUpsTaken: sc.powerMask,
    treatsLeft: eaten.filter((e) => !e).length,
    input: sc.buffered,
    timers: { ...base.timers, countdown: 0, grace: 0, frightened: 0, ...timers },
  };
}

describe("Property 10: Normal catch costs one life and resets", () => {
  it("a normal catch costs exactly one life, resets both movers and starts countdown then grace", () => {
    fc.assert(
      fc.property(scenarioArb, (sc) => {
        const ctx = makeCtx(sc.maze);
        const start = catchState(ctx, sc, {});
        const run = runSim(ctx, start, 1);
        const next = run.final;

        expect(next.lives).toBe(sc.lives - 1);
        // Score only grows by Treats eaten on the way; eaten and taken sets never shrink.
        const newlyEaten = next.treatsEaten.filter((e, i) => e && !start.treatsEaten[i]).length;
        expect(next.score).toBe(start.score + 10 * newlyEaten);
        expect(next.treatsEaten.every((e, i) => e || !start.treatsEaten[i])).toBe(true);
        expect(next.treatsLeft).toBe(start.treatsLeft - newlyEaten);
        expect(next.powerUpsTaken).toEqual(start.powerUpsTaken);
        expect(next.timers.frightened).toBe(0);
        expect(next.monsters.every((m) => m.denWait === 0)).toBe(true);
        expect(next.input).toBeNull();

        // The catch starts the death beat on every life, the last one included (7.5).
        expect(next.screen).toBe("deathBeat");
        expect(next.timers.deathBeat).toBe(BEAT_TICKS);
        const afterBeat = runSim(ctx, next, BEAT_TICKS).final;

        if (sc.lives === 1) {
          expect(afterBeat.screen).toBe("gameOver");
          // Game over is final: further Ticks change nothing.
          const later = runSim(ctx, afterBeat, 5).final;
          expect(later.screen).toBe("gameOver");
          expect(later.lives).toBe(0);
          expect(later.score).toBe(next.score);
          return;
        }

        // Lives remain: after the beat both movers reset and the (shortened) countdown starts.
        expect(afterBeat.screen).toBe("countdown");
        expect(afterBeat.woody.pos).toEqual({ kind: "junction", junctionId: sc.maze.puppyStart });
        for (const m of afterBeat.monsters) {
          expect(m.pos).toEqual({ kind: "junction", junctionId: sc.maze.den });
          expect(m.plan).toEqual([]);
        }
        expect(afterBeat.resetEpoch).toBe(start.resetEpoch + 1);
        expect(afterBeat.timers.countdown).toBe(COUNTDOWN_TICKS - BEAT_TICKS);

        // After the countdown, play begins with a 120 Tick Grace_Period in which Wolfy waits
        // at the Den and no life is lost, even if Woody walks to the Den.
        const countdown = runSim(ctx, afterBeat, COUNTDOWN_TICKS - BEAT_TICKS);
        const playing = countdown.final;
        expect(playing.screen).toBe("playing");
        expect(playing.timers.grace).toBe(GRACE_TICKS);
        expect(playing.lives).toBe(next.lives);
        const grace = runSim(ctx, playing, GRACE_TICKS);
        for (const s of grace.states) {
          expect(s.lives).toBe(next.lives);
          expect(s.screen).toBe("playing");
          expect(s.monsters[0]!.pos).toEqual({ kind: "junction", junctionId: sc.maze.den });
        }
        expect(grace.final.timers.grace).toBe(0);
      }),
      propConfig("Property 10: Normal catch costs one life and resets"),
    );
  });

  it("the third lost life leads to gameOver after exactly three catches", () => {
    fc.assert(
      fc.property(scenarioArb, (sc) => {
        const ctx = makeCtx(sc.maze);
        let state = catchState(ctx, { ...sc, lives: 3 }, {});
        for (let expected = 2; expected >= 0; expected--) {
          state = runSim(ctx, state, 1).final;
          expect(state.lives).toBe(expected);
          expect(state.screen).toBe("deathBeat");
          state = runSim(ctx, state, BEAT_TICKS).final;
          if (expected === 0) {
            expect(state.screen).toBe("gameOver");
            break;
          }
          expect(state.screen).toBe("countdown");
          // Re-create the catch: same maze and Treats, Woody and Wolfy back within the radius.
          state = { ...catchState(ctx, { ...sc, lives: expected }, {}), score: state.score, treatsEaten: state.treatsEaten, treatsLeft: state.treatsLeft };
        }
      }),
      propConfig("Property 10: third life lost"),
    );
  });

  it("no life is lost while Wolfy is in Grace_Period, Den_Wait or Frightened_Mode", () => {
    fc.assert(
      fc.property(scenarioArb, fc.constantFrom("grace", "denWait", "frightened"), (sc, mode) => {
        const ctx = makeCtx(sc.maze);
        const timers =
          mode === "grace" ? { grace: sc.graceLeft } : mode === "frightened" ? { frightened: sc.frightenedLeft } : {};
        const start = catchState(ctx, sc, timers, mode === "denWait" ? sc.denWaitLeft : 0);
        const next = runSim(ctx, start, 1).final;
        expect(next.lives).toBe(sc.lives);
        expect(next.screen).toBe("playing");
      }),
      propConfig("Property 10: no catch while held or frightened"),
    );
  });
});
