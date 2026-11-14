// Screen transitions of the Simulation: countdown, stage clear, life loss, Wolfy catch,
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
 * Woody was caught by a normal Wolfy: one life lost. Frightened and Den_Wait end and the
 * buffer is cleared. With lives left: positions reset and a countdown starts. At 0 lives: game over.
 */
export function loseLife(state: GameState, ctx: SimContext): GameState {
  const lives = Math.max(0, state.lives - 1);
  const cleared: GameState = {
    ...state,
    lives,
    input: null,
    timers: { ...state.timers, frightened: 0, denWait: 0, grace: 0, replan: 0 },
  };
  if (lives === 0) return { ...cleared, screen: "gameOver" };
  return resetPositions(cleared, ctx);
}

/**
 * Woody caught a frightened Wolfy: +200, Wolfy goes to the Den, Frightened ends and
 * Den_Wait starts. No life is lost.
 */
export function catchFrightenedWolfy(state: GameState, ctx: SimContext): GameState {
  return {
    ...state,
    score: state.score + ctx.config.points.wolfyCatch,
    wolfy: { pos: { kind: "junction", junctionId: ctx.maze.den }, plan: [], last: null },
    timers: {
      ...state.timers,
      frightened: 0,
      denWait: ticks(ctx.config, ctx.config.seconds.denWait),
      replan: 0,
    },
  };
}

function down(n: number): number {
  return n > 0 ? n - 1 : 0;
}

/**
 * End-of-Tick timers of the `playing` Screen. Frightened keeps counting during Den_Wait (8.5),
 * so Wolfy is released frightened if the timer still runs (12.5). Replan is forced to 0 when
 * Den_Wait ends or Frightened ends, so Wolfy replans in the right mode at once.
 */
export function tickPlayingTimers(timers: Timers): Timers {
  const denWait = down(timers.denWait);
  const frightened = down(timers.frightened);
  const modeChanged = (timers.denWait > 0 && denWait === 0) || (timers.frightened > 0 && frightened === 0);
  return {
    ...timers,
    grace: down(timers.grace),
    frightened,
    denWait,
    replan: modeChanged ? 0 : down(timers.replan),
  };
}

/** Raises `highScore` to `score` when it is higher and emits the `highScore` Effect. */
export function finalizeHighScore(state: GameState, ctx: SimContext): { state: GameState; effects: Effect[] } {
  if (state.score <= state.highScore) return { state, effects: [] };
  return {
    state: { ...state, highScore: state.score },
    effects: [{ kind: "highScore", neighbourhoodId: ctx.maze.neighbourhoodId, value: state.score }],
  };
}
