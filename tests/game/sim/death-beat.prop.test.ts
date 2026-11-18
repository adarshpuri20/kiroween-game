// characters-feel-world task 3.6: Property 4, the death beat state machine (Requirement 7).
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG, ticks } from "../../../game/config";
import { loseLife, tickDeathBeat } from "../../../game/sim/screens";
import { countdownTicks, type GameState, type Screen } from "../../../game/sim/state";
import { playingRound, releaseCtx } from "../../support/release-maze";
import { propConfig } from "../../support/prop-config";

const ctx = releaseCtx();
const beatTicks = Math.max(1, ticks(DEFAULT_CONFIG, DEFAULT_CONFIG.seconds.deathBeat));
const others: readonly Screen[] = ["countdown", "playing", "paused", "stageCleared", "gameOver"];

function beatState(n: number, lives: number, score: number): GameState {
  const base = playingRound(ctx);
  return {
    ...base,
    screen: "deathBeat",
    lives,
    score,
    timers: { ...base.timers, deathBeat: n, frightened: 0, grace: 0 },
  };
}

describe("Feature: characters-feel-world, Property 4: death beat state machine", () => {
  it("counts down, then resets into a shortened countdown or ends the game", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: beatTicks }),
        fc.integer({ min: 0, max: DEFAULT_CONFIG.lives }),
        fc.nat(5000),
        (n, lives, score) => {
          const s = beatState(n, lives, score);
          const next = tickDeathBeat(s, ctx);
          if (n > 1) {
            expect(next.screen).toBe("deathBeat");
            expect(next).toEqual({ ...s, timers: { ...s.timers, deathBeat: n - 1 } });
          } else if (lives > 0) {
            expect(next.screen).toBe("countdown");
            expect(next.timers.countdown).toBe(countdownTicks(DEFAULT_CONFIG) - beatTicks);
            expect(next.timers.deathBeat).toBe(0);
            expect(next.resetEpoch).toBe(s.resetEpoch + 1);
            expect(next.lives).toBe(lives);
            expect(next.score).toBe(score);
            expect(next.treatsEaten).toEqual(s.treatsEaten);
            expect(next.treatsLeft).toBe(s.treatsLeft);
          } else {
            expect(next.screen).toBe("gameOver");
            expect(next.timers.deathBeat).toBe(0);
            expect(next.woody).toEqual(s.woody);
            expect(next.monsters).toEqual(s.monsters);
            expect(next.score).toBe(score);
            expect(next.treatsEaten).toEqual(s.treatsEaten);
            expect(next.treatsLeft).toBe(s.treatsLeft);
          }
        },
      ),
      propConfig("Feature: characters-feel-world, Property 4: death beat state machine"),
    );
  });

  it("any other screen is returned unchanged", () => {
    fc.assert(
      fc.property(fc.constantFrom(...others), fc.integer({ min: 0, max: 3 }), fc.nat(60), (screen, lives, n) => {
        const base = beatState(n, lives, 0);
        const s: GameState = { ...base, screen };
        expect(tickDeathBeat(s, ctx)).toBe(s);
      }),
      propConfig("Feature: characters-feel-world, Property 4: death beat state machine (other screens)"),
    );
  });

  it("loseLife from playing enters deathBeat with the full beat timer", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: DEFAULT_CONFIG.lives }),
        fc.nat(5000),
        fc.nat(300),
        (lives, score, frightened) => {
          const p = playingRound(ctx);
          const s: GameState = { ...p, lives, score, timers: { ...p.timers, frightened } };
          const next = loseLife(s, ctx);
          expect(next.screen).toBe("deathBeat");
          expect(next.timers.deathBeat).toBe(beatTicks);
          expect(next.lives).toBe(lives - 1);
          expect(next.score).toBe(score);
          expect(next.woody).toEqual(s.woody);
          expect(next.monsters).toEqual(s.monsters);
        },
      ),
      propConfig("Feature: characters-feel-world, Property 4: death beat state machine (loseLife)"),
    );
  });
});
