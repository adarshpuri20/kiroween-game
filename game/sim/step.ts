// One Tick of the Simulation, in the fixed order of the design:
// events, held Screens, countdown, stage cleared, playing, high-score finalize, tick + 1.
// Pure: reads no clock, storage or DOM; never mutates its inputs; never throws.
import { stepMetres, ticks } from "../config";
import { applyEvents } from "./apply-events";
import { isCatch } from "./catch";
import type { InputEvent } from "./events";
import {
  catchFrightenedWolfy,
  enterStageCleared,
  finalizeHighScore,
  loseLife,
  tickCountdown,
  tickPlayingTimers,
  tickStageClear,
} from "./screens";
import type { Effect, GameState, SimContext } from "./state";
import { advanceWolfy, isFrightened, isWolfyHeld } from "./wolfy";
import { advanceWoody } from "./woody";

export type StepResult = { state: GameState; effects: Effect[] };

/** The `playing` Screen for one Tick. */
function tickPlaying(state: GameState, ctx: SimContext): GameState {
  const { config } = ctx;

  // a. Woody advances and sweeps Treats and Power_Ups.
  const adv = advanceWoody(state, { ...ctx }, stepMetres(config, config.woodySpeed));
  let timers = state.timers;
  if (adv.tookPowerUp) {
    // A fresh value, never added to the old one; Wolfy replans in the new mode this Tick.
    timers = { ...timers, frightened: ticks(config, config.seconds.frightened), replan: 0 };
  }
  const afterWoody: GameState = {
    ...state,
    woody: adv.woody,
    input: adv.input,
    treatsEaten: adv.treatsEaten,
    powerUpsTaken: adv.powerUpsTaken,
    treatsLeft: state.treatsLeft - adv.treatsCollected,
    score: state.score + adv.scoreGain,
    timers,
  };

  // b. The last Treat wins over a catch in the same Tick; Wolfy does not move.
  if (afterWoody.treatsLeft <= 0) return enterStageCleared(afterWoody, ctx);

  // c. Wolfy replans on the beat and moves (held at the Den during Grace and Den_Wait).
  const moved = advanceWolfy(afterWoody.wolfy, afterWoody.woody.pos, afterWoody.timers, ctx);
  const afterWolfy: GameState = { ...afterWoody, wolfy: moved.wolfy, timers: moved.timers };

  // d. Catch test, skipped while Wolfy is held.
  if (!isWolfyHeld(afterWolfy.timers) && isCatch(ctx.index, afterWolfy.woody.pos, afterWolfy.wolfy.pos, config.catchRadius)) {
    // Frightened and normal are one branch, so a frightened catch never also costs a life (12.8).
    return isFrightened(afterWolfy.timers) ? finishTick(catchFrightenedWolfy(afterWolfy, ctx)) : loseLife(afterWolfy, ctx);
  }

  // e. Timers.
  return finishTick(afterWolfy);
}

function finishTick(state: GameState): GameState {
  return { ...state, timers: tickPlayingTimers(state.timers) };
}

export function step(state: GameState, ctx: SimContext, events: readonly InputEvent[]): StepResult {
  const s = applyEvents(state, ctx, events);

  let next: GameState;
  switch (s.screen) {
    case "paused":
    case "gameOver":
      return { state: s, effects: [] };
    case "countdown":
      next = tickCountdown(s, ctx);
      break;
    case "stageCleared":
      next = tickStageClear(s, ctx);
      break;
    case "playing":
      next = tickPlaying(s, ctx);
      break;
  }

  const finalized = finalizeHighScore(next, ctx);
  return { state: { ...finalized.state, tick: finalized.state.tick + 1 }, effects: finalized.effects };
}
