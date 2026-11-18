// Screen transitions of the Simulation: countdown, stage clear, life loss (catches are in catches.ts),
// timers, high-score finalize. Pure; never mutates its inputs; never throws.
import { ticks } from "../config";
import { type Effect, type GameState, type SimContext, type Timers, restartStage, resetPositions } from "./state";

/** The countdown number shown now: 3, 2 or 1 (0 outside the countdown). */
export function countdownNumber(state: GameState, ctx: SimContext): number {
  if (state.screen !== "countdown") return 0;
  const perNumber = Math.max(1, ticks(ctx.config, ctx.config.seconds.countdownStep));
  return Math.ceil(state.timers.countdown / perNumber);
}

/**
 * One Tick of the countdown. At the end the Screen becomes `playing` and the Grace_Period
 * starts. The Input_Buffer is left alone, so the latest press is taken when play starts (15.2).
 */
export function tickCountdown(state: GameState, ctx: SimContext): GameState {
  const left = Math.max(0, state.timers.countdown - 1);
  if (left > 0) return { ...state, timers: { ...state.timers, countdown: left } };
  return {
    ...state,
    screen: "playing",
    timers: { ...state.timers, countdown: 0, grace: ticks(ctx.config, ctx.config.seconds.grace) },
  };
}

/** Enters the stage cleared Screen with the 3 s wait. */
export function enterStageCleared(state: GameState, ctx: SimContext): GameState {
  return {
    ...state,
    screen: "stageCleared",
    input: null,
    timers: { ...state.timers, stageClear: ticks(ctx.config, ctx.config.seconds.stageClear) },
  };
}

/** One Tick of the stage cleared wait. At 0 the Stage restarts into a countdown. */
export function tickStageClear(state: GameState, ctx: SimContext): GameState {
  const left = Math.max(0, state.timers.stageClear - 1);
  if (left > 0) return { ...state, timers: { ...state.timers, stageClear: left } };
  return restartStage({ ...state, timers: { ...state.timers, stageClear: 0 } }, ctx);
}

/**
 * Woody was caught by a normal monster: one life lost and the catch beat starts (Requirement 7).
 * Positions stay frozen for the beat, on the last life too (7.5); `tickDeathBeat` then resets
 * positions into a countdown or ends the game. Frightened ends and the buffer is cleared.
 */
export function loseLife(state: GameState, ctx: SimContext): GameState {
  const lives = Math.max(0, state.lives - 1);
  return {
    ...state,
    screen: "deathBeat",
    lives,
    input: null,
    timers: {
      ...state.timers,
      frightened: 0,
      grace: 0,
      deathBeat: Math.max(1, ticks(ctx.config, ctx.config.seconds.deathBeat)),
    },
  };
}

/**
 * One Tick of the catch beat. At the end: lives left reset positions into a countdown that is
 * shortened by the beat length (so catch to control is unchanged); no lives left is game over.
 */
export function tickDeathBeat(state: GameState, ctx: SimContext): GameState {
  if (state.screen !== "deathBeat") return state;
  const beat = state.timers.deathBeat;
  const left = Math.max(0, beat - 1);
  if (left > 0) return { ...state, timers: { ...state.timers, deathBeat: left } };
  if (state.lives <= 0) return { ...state, screen: "gameOver", timers: { ...state.timers, deathBeat: 0 } };
  const reset = resetPositions(state, ctx);
  const beatTicks = Math.max(1, ticks(ctx.config, ctx.config.seconds.deathBeat));
  return {
    ...reset,
    timers: { ...reset.timers, countdown: Math.max(1, reset.timers.countdown - beatTicks), deathBeat: 0 },
  };
}

function down(n: number): number {
  return n > 0 ? n - 1 : 0;
}

/** End-of-Tick timers of the `playing` Screen. Each monster's Den_Wait counts down in `step`. */
export function tickPlayingTimers(timers: Timers): Timers {
  return { ...timers, grace: down(timers.grace), frightened: down(timers.frightened) };
}

/** Counts every monster's Den_Wait down by one Tick. */
export function tickDenWaits(monsters: GameState["monsters"]): GameState["monsters"] {
  return monsters.map((m) => (m.denWait > 0 ? { ...m, denWait: m.denWait - 1 } : m));
}

/** Raises `highScore` to `score` when it is higher and emits the `highScore` Effect. */
export function finalizeHighScore(state: GameState, ctx: SimContext): { state: GameState; effects: Effect[] } {
  if (state.score <= state.highScore) return { state, effects: [] };
  return {
    state: { ...state, highScore: state.score },
    effects: [{ kind: "highScore", neighbourhoodId: ctx.maze.neighbourhoodId, value: state.score }],
  };
}
