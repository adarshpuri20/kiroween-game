// The recorded idle-Woody round of the `play` scenario (characters-feel-world task 14.3, design.md F6.4, Requirement 37.4).
// Pure: it drives the sim only through `createRound` and `step` with no input and no beat plans (monsters take their
// Local_Plan), so the same context always gives the same states. Development-only; nothing is drawn here.
import { createRound, type GameState, type SimContext } from "../../sim/state";
import { step } from "../../sim/step";
import { GAME_OVER_TAIL, MAX_RECORDED_TICKS } from "./scenario-schedule";

/** Countdown, play, catches, deathBeat resets and game over, then GAME_OVER_TAIL more entries of the game-over state. */
export function recordIdleRound(ctx: SimContext, maxTicks: number = MAX_RECORDED_TICKS): GameState[] {
  const states: GameState[] = [createRound(ctx, 0)];
  let over = 0;
  while (states.length < maxTicks) {
    const cur = states[states.length - 1]!;
    if (cur.screen === "gameOver" && ++over >= GAME_OVER_TAIL) break;
    states.push(step(cur, ctx, []).state);
  }
  return states;
}
