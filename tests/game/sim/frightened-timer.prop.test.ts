// Feature: game-loop, Property 9: Frightened timer restarts and never stacks
// **Validates: Requirements 8.3, 8.4, 8.5, 8.6, 12.5, 18.7**
//
// Timer model checked on every Tick: the take Tick sets the timer to 480 and the same Tick's
// end-of-Tick countdown makes it 479 (the take Tick is Tick 1 of the 480). Any other Tick
// counts down by one to 0. So a second take after any gap gives 479 again, never 479 + remainder.
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG, ticks } from "../../../game/config";
import type { Dir, InputEvent } from "../../../game/sim/events";
import { createRound, type GameState, type SimContext } from "../../../game/sim/state";
import type { Maze } from "../../../maze/types";
import { propConfig } from "../../support/prop-config";
import { makeCtx, runSim } from "../../support/sim-run";
import { syntheticMazeArb } from "../../support/synthetic-maze";

const FRIGHTENED = ticks(DEFAULT_CONFIG, DEFAULT_CONFIG.seconds.frightened);
const DEN_WAIT = ticks(DEFAULT_CONFIG, DEFAULT_CONFIG.seconds.denWait);

const AFTER_TAKE_TICK = FRIGHTENED - 1; // timer value at the end of the take Tick

const takenCount = (s: GameState): number => s.powerUpsTaken.filter(Boolean).length;

/**
 * A `playing` state with Woody 0.5 m (or half a Corridor) from Junction of Power_Up `powerIndex`,
 * heading into it, so the next Tick takes it. `treatsLeft` is raised so the Stage cannot clear.
 */
function stateNearPowerUp(
  ctx: SimContext,
  base: GameState,
  powerIndex: number,
  incidencePick: number,
  timers: Partial<GameState["timers"]>,
  denWait = 0, // monster 0's Den_Wait in Ticks
): GameState {
  const maze: Maze = ctx.maze;
  const junctionId = maze.powerUps[powerIndex % maze.powerUps.length]!.junctionId;
  const list = ctx.index.incident.get(junctionId)!;
  const inc = list[incidencePick % list.length]!;
  const length = maze.corridors.find((c) => c.id === inc.corridorId)!.length;
  const d = Math.min(0.5, length / 2);
  const powerUpsTaken = base.powerUpsTaken.map((v, i) => (i === powerIndex % maze.powerUps.length ? false : v));
  return {
    ...base,
    screen: "playing",
    treatsLeft: base.treatsLeft + 1_000_000,
    powerUpsTaken,
    input: null,
    monsters: base.monsters.map((m, i) => (i === 0 ? { ...m, denWait } : m)),
    woody: {
      pos: { kind: "corridor", corridorId: inc.corridorId, distance: inc.end === "start" ? d : length - d },
      dir: inc.end === "start" ? -1 : 1,
      heading: { x: 1, y: 0 },
      arrivedBy: null,
      trail: [],
    },
    timers: { ...base.timers, ...timers },
  };
}

/**
 * Checks the timer model on every Tick of a run. Stops (without failing) when the run leaves
 * `playing` or Woody catches the frightened Wolfy, which ends Frightened_Mode on purpose (12.2).
 * Returns the number of Ticks checked.
 */
function checkTimerModel(initial: GameState, states: readonly GameState[]): number {
  let prev = initial;
  let checked = 0;
  for (const cur of states) {
    if (cur.screen !== "playing") return checked;
    const took = takenCount(cur) > takenCount(prev);
    const expected = took ? AFTER_TAKE_TICK : Math.max(prev.timers.frightened - 1, 0);
    expect(cur.timers.frightened).toBeLessThanOrEqual(FRIGHTENED);
    // A catch ends frightened mode for that monster only; the shared timer keeps running (10.4).
    expect(cur.timers.frightened).toBe(expected);
    checked++;
    prev = cur;
  }
  return checked;
}

const eventsArb = fc.array(fc.option(fc.constantFrom<Dir>("up", "down", "left", "right"), { nil: null }), {
  minLength: 480,
  maxLength: 480,
});

describe("Property 9: Frightened timer restarts and never stacks", () => {
  it("the configured Frightened duration is 480 Ticks", () => {
    expect(FRIGHTENED).toBe(480);
  });

  it("a second Power_Up take after a gap of 0 to 479 Ticks restarts the timer without adding", () => {
    const arb = fc.record({
      maze: syntheticMazeArb,
      p: fc.nat(),
      q: fc.nat(),
      incP: fc.nat(),
      incQ: fc.nat(),
      gap: fc.integer({ min: 0, max: 479 }),
      events: eventsArb,
    });
    fc.assert(
      fc.property(arb, ({ maze, p, q, incP, incQ, gap, events }) => {
        const ctx = makeCtx(maze);
        // Grace_Period holds Wolfy at the Den for the whole run, so no catch interferes.
        const held = { grace: 100_000, frightened: 0 };
        const start = stateNearPowerUp(ctx, createRound(ctx, 0), p, incP, held);

        // First take.
        const first = runSim(ctx, start, 1);
        expect(takenCount(first.final)).toBe(takenCount(start) + 1);
        expect(first.final.timers.frightened).toBe(AFTER_TAKE_TICK);

        // `gap` Ticks of arbitrary moves in between (other Power_Ups may be taken too).
        const inputs: InputEvent[][] = events.slice(0, gap).map((d) => (d === null ? [] : [{ type: "dir", dir: d }]));
        const between = runSim(ctx, first.final, inputs);
        expect(checkTimerModel(first.final, between.states)).toBe(gap);

        // Second take: Woody is placed next to a Power_Up (not yet taken) and takes it.
        const second = stateNearPowerUp(ctx, between.final, q, incQ, {});
        // The gap Ticks may themselves have taken another Power_Up, so the old value is not fixed.
        expect(second.timers.frightened).toBeLessThanOrEqual(AFTER_TAKE_TICK);
        const run = runSim(ctx, second, 1);
        expect(takenCount(run.final)).toBe(takenCount(second) + 1);
        // 479 after the take Tick, not 479 + (479 - gap), and never above 480.
        expect(run.final.timers.frightened).toBe(AFTER_TAKE_TICK);
      }),
      propConfig("Property 9: second take restarts"),
    );
  });

  it("after one take Wolfy is frightened for exactly 480 Ticks, counting through Den_Wait, then returns to normal", () => {
    const arb = fc.record({
      maze: syntheticMazeArb,
      p: fc.nat(),
      incP: fc.nat(),
      denWait: fc.integer({ min: 0, max: DEN_WAIT }),
    });
    fc.assert(
      fc.property(arb, ({ maze, p, incP, denWait }) => {
        const ctx = makeCtx(maze);
        const start = stateNearPowerUp(ctx, createRound(ctx, 0), p, incP, { grace: 0, frightened: 0 }, denWait);
        const run = runSim(ctx, start, FRIGHTENED + 20);

        // Den_Wait does not pause the Frightened timer: values follow 479, 478, ... from the take Tick.
        const checked = checkTimerModel(start, run.states);
        // Woody keeps moving and may take another Power_Up, which restarts the timer (8.4); stop there.
        const oneTake = takenCount(start) + 1;
        let single = 0;
        // A frightened catch restarts that monster's Den_Wait (10.4); the timer goes on, but stop checking Den_Wait there.
        const caughtAt = (i: number): boolean =>
          run.states[i]!.monsters[0]!.denWait > (i === 0 ? start : run.states[i - 1]!).monsters[0]!.denWait;
        while (single < checked && takenCount(run.states[single]!) === oneTake && !caughtAt(single)) single++;
        for (let i = 0; i < single; i++) {
          expect(run.states[i]!.timers.frightened).toBe(Math.max(AFTER_TAKE_TICK - i, 0));
          // Den_Wait counts down in the same Ticks as the Frightened timer.
          expect(run.states[i]!.monsters[0]!.denWait).toBe(Math.max(denWait - 1 - i, 0));
        }
        if (single === FRIGHTENED + 20) {
          // Frightened lasted exactly 480 Ticks: 0 at the end of Tick 480, still above 0 one Tick earlier.
          expect(run.states[FRIGHTENED - 2]!.timers.frightened).toBe(1);
          expect(run.states[FRIGHTENED - 1]!.timers.frightened).toBe(0);
          // The monster is back in normal mode on the next Tick.
          expect(run.states[FRIGHTENED]!.monsters[0]!.mode).toBe("normal");
        }
      }),
      propConfig("Property 9: single take lasts 480 Ticks"),
    );
  });
});
