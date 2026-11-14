// Feature: game-loop, Property 6: Score accounting
// **Validates: Requirements 6.2, 6.4, 6.5, 8.2, 8.10, 8.11, 12.1, 12.6, 18.4**
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { GameState, SimContext } from "../../../game/sim/state";
import { createRound } from "../../../game/sim/state";
import type { Maze } from "../../../maze/types";
import { gaslampAvailable, gaslampMaze, gaslampName } from "../../support/gaslamp";
import { propConfig } from "../../support/prop-config";
import { makeCtx, runSim, simEventsArb } from "../../support/sim-run";
import { withMonster0 } from "../../support/monsters";
import { syntheticMazeArb } from "../../support/synthetic-maze";

const TREAT = 10;
const POWER_UP = 50;
const WOLFY_CATCH = 200;

const newlyTrue = (before: readonly boolean[], after: readonly boolean[]): number =>
  after.reduce((n, v, i) => n + (v && !before[i] ? 1 : 0), 0);
const lostFlags = (before: readonly boolean[], after: readonly boolean[]): boolean =>
  after.some((v, i) => !v && before[i]);

/** Checks one Tick transition. Returns an error text, or null; `catches` counts awarded catches. */
function checkTick(prev: GameState, next: GameState, tally: { catches: number }): string | null {
  if (next.score < prev.score) return `score decreased ${prev.score} -> ${next.score}`;
  const delta = next.score - prev.score;

  const restarted = prev.screen === "stageCleared" && next.resetEpoch === prev.resetEpoch + 1;
  if (restarted) {
    // A stage restart restores every Treat and Power_Up and keeps the score.
    if (delta !== 0) return `stage restart changed score by ${delta}`;
    if (next.treatsEaten.some(Boolean) || next.powerUpsTaken.some(Boolean)) return "restart left flags set";
    return next.treatsLeft === next.treatsEaten.length ? null : "restart treatsLeft wrong";
  }

  if (lostFlags(prev.treatsEaten, next.treatsEaten)) return "a Treat became uneaten within a stage";
  if (lostFlags(prev.powerUpsTaken, next.powerUpsTaken)) return "a Power_Up became untaken within a stage";
  const treats = newlyTrue(prev.treatsEaten, next.treatsEaten);
  const powerUps = newlyTrue(prev.powerUpsTaken, next.powerUpsTaken);
  if (next.treatsLeft !== next.treatsEaten.filter((e) => !e).length) return "treatsLeft disagrees with treatsEaten";

  const rest = delta - treats * TREAT - powerUps * POWER_UP;
  if (rest === WOLFY_CATCH) {
    // A catch award needs a playing Tick, ends Frightened, starts Den_Wait and costs no life.
    tally.catches += 1;
    // Events apply before the Tick runs, so a resume and a catch can share a Tick; prev.screen is not checked.
    if (next.monsters.every((m) => m.denWait <= 0)) return "catch did not start a Den_Wait";
    if (next.lives !== prev.lives) return "frightened catch changed lives";
    return null;
  }
  if (rest !== 0) return `score rose by ${delta} with ${treats} Treats and ${powerUps} Power_Ups (extra ${rest})`;
  if (prev.screen === "gameOver" && delta !== 0) return "score changed after game over";
  return null;
}

function checkRun(ctx: SimContext, initial: GameState, events: Parameters<typeof runSim>[2], tally: { catches: number }) {
  const run = runSim(ctx, initial, events);
  let prev = run.initial;
  for (const [i, s] of run.states.entries()) {
    const err = checkTick(prev, s, tally);
    if (err !== null) return `Tick ${i + 1}: ${err}`;
    prev = s;
  }
  return null;
}

const playing = (state: GameState): GameState => ({
  ...state,
  screen: "playing",
  timers: { ...state.timers, countdown: 0, grace: 0 },
});

describe("Property 6: Score accounting", () => {
  it.skipIf(!gaslampAvailable)(gaslampName("score rises only by 10, 50 and 200 on the Gaslamp Maze"), () => {
    const ctx = makeCtx(gaslampMaze!);
    const tally = { catches: 0 };
    fc.assert(
      fc.property(fc.boolean(), simEventsArb(), (skipCountdown, events) => {
        const round = createRound(ctx, 0);
        const err = checkRun(ctx, skipCountdown ? playing(round) : round, events, tally);
        expect(err).toBeNull();
      }),
      propConfig("Property 6: Score accounting (Gaslamp)"),
    );
  }, 60000);

  it("score rises only by 10 per new Treat, 50 per new Power_Up, 200 per catch", () => {
    const tally = { catches: 0 };
    fc.assert(
      fc.property(syntheticMazeArb, fc.boolean(), simEventsArb(), (maze: Maze, skipCountdown, events) => {
        const ctx = makeCtx(maze);
        const round = createRound(ctx, 0);
        const err = checkRun(ctx, skipCountdown ? playing(round) : round, events, tally);
        expect(err).toBeNull();
      }),
      propConfig("Property 6: Score accounting"),
    );
  });

  it("a frightened catch adds exactly 200 once, also while Treats are swept", () => {
    const tally = { catches: 0 };
    const arb = syntheticMazeArb.chain((maze) =>
      fc.record({
        maze: fc.constant(maze),
        corridor: fc.constantFrom(...maze.corridors.filter((c) => c.from !== c.to && c.length >= 8)),
        gap: fc.double({ min: 0.5, max: 2.5, noNaN: true }),
        events: simEventsArb(120),
      }),
    );
    fc.assert(
      fc.property(arb, ({ maze, corridor, gap, events }) => {
        const ctx = makeCtx(maze);
        const woodyAt = 1;
        let initial: GameState = {
          ...playing(createRound(ctx, 0)),
          woody: {
            pos: { kind: "corridor", corridorId: corridor.id, distance: woodyAt },
            dir: 1,
            heading: { x: 1, y: 0 },
            arrivedBy: null,
            trail: [],
          },
        };
        initial = withMonster0(initial, {
          mode: "frightened",
          released: true,
          pos: { kind: "corridor", corridorId: corridor.id, distance: Math.min(corridor.length - 0.1, woodyAt + gap) },
        });
        const frightened = { ...initial, timers: { ...initial.timers, frightened: 480 } };
        const err = checkRun(ctx, frightened, events, tally);
        expect(err).toBeNull();
      }),
      propConfig("Property 6: frightened catch scoring"),
    );
    // Guard against a vacuous run: the scenario must actually produce catches.
    expect(tally.catches).toBeGreaterThan(0);
  });
});
