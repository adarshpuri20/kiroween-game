// One Tick of the Simulation, in the fixed order of the design:
// events, held Screens, countdown, stage cleared, playing, high-score finalize, tick + 1.
// Pure: reads no clock, storage or DOM; never mutates its inputs; never throws.
import { stepMetres, ticks } from "../config";
import { applyEvents } from "./apply-events";
import { applyBeatPlans, planOffBeat, type BeatPlans } from "./apply-plans";
import { updateModes } from "./release";
import { recordTrail } from "./trail";
import { resolveCatches } from "./catches";
import type { InputEvent } from "./events";
import { advanceMonster } from "./monsters";
import {
  enterStageCleared,
  finalizeHighScore,
  tickCountdown,
  tickDeathBeat,
  tickDenWaits,
  tickPlayingTimers,
  tickStageClear,
} from "./screens";
import type { Effect, GameState, SimContext } from "./state";
import { buildSnapshot } from "./snapshot";
import { advanceWoody } from "./woody";

export type StepResult = { state: GameState; effects: Effect[] };

/** The `playing` Screen for one Tick. */
function tickPlaying(
  state: GameState,
  ctx: SimContext,
  beatPlans: BeatPlans | undefined,
): { state: GameState; effects: Effect[] } {
  const { config } = ctx;

  // a. Woody advances and sweeps Treats and Power_Ups.
  const adv = advanceWoody(state, { ...ctx }, stepMetres(config, config.woodySpeed));
  let timers = state.timers;
  let chain = state.chain;
  if (adv.tookPowerUp) {
    // A fresh value, never added to the old one; the Catch_Chain restarts.
    timers = { ...timers, frightened: ticks(config, config.seconds.frightened) };
    chain = 0;
  }
  const afterWoody: GameState = {
    ...state,
    woody: { ...adv.woody, trail: recordTrail(state.woody.trail, adv.woody.pos, state.beat.phase, config) },
    input: adv.input,
    treatsEaten: adv.treatsEaten,
    powerUpsTaken: adv.powerUpsTaken,
    treatsLeft: state.treatsLeft - adv.treatsCollected,
    score: state.score + adv.scoreGain,
    chain,
    timers,
  };

  // b. The last Treat wins over a catch in the same Tick; the monsters do not move.
  if (afterWoody.treatsLeft <= 0) return { state: enterStageCleared(afterWoody, ctx), effects: [] };

  // c. Mode changes and release (Release_Clock), Power_Up, beat plans, off-beat plans, movement.
  const upd = updateModes(afterWoody.monsters, state.timers.frightened, state.timers.grace, state.releaseClock, config);
  const changed = upd.changed.slice();
  const monsters = upd.monsters.map((m, i) => {
    if (!adv.tookPowerUp) return m;
    if (m.denWait > 0) return { ...m, frightenOnRelease: true };
    changed[i] = changed[i] === true || m.released;
    return { ...m, mode: "frightened" as const };
  });
  let current: GameState = { ...afterWoody, monsters };
  if (afterWoody.beat.phase === 0) {
    if (beatPlans === undefined) {
      // No Coordinator: every released monster takes its Local_Plan on the Beat.
      current.monsters.forEach((m, i) => {
        if (m.released) changed[i] = true;
      });
    } else {
      current = applyBeatPlans(current, ctx, beatPlans);
    }
  }
  const world = buildSnapshot(current, ctx);
  const moved = current.monsters.map((m, i) => {
    if (!m.released) return m;
    const planned = changed[i] === true ? planOffBeat(m, world, ctx) : m;
    return advanceMonster(planned, world, false, ctx);
  });
  const afterMove: GameState = { ...current, monsters: moved };

  // d. Catch pass over all four monsters (held ones are skipped inside).
  const caught = resolveCatches(afterMove, ctx);
  // A life loss resets everything and ends the Tick; a frightened catch finishes the Tick.
  if (caught.state.screen !== "playing" || caught.state.resetEpoch !== afterMove.resetEpoch) {
    return { state: caught.state, effects: caught.effects };
  }

  // e. Timers.
  return { state: finishTick(caught.state, ctx), effects: caught.effects };
}

function finishTick(state: GameState, ctx: SimContext): GameState {
  const length = Math.max(1, ctx.config.tickRate); // one Beat is one second
  const phase = state.beat.phase + 1;
  return {
    ...state,
    timers: tickPlayingTimers(state.timers),
    // The Release_Clock runs from the Tick Grace is over.
    releaseClock: state.timers.grace === 0 ? state.releaseClock + 1 : state.releaseClock,
    monsters: tickDenWaits(state.monsters),
    beat: phase >= length ? { index: state.beat.index + 1, phase: 0 } : { index: state.beat.index, phase },
  };
}

export function step(state: GameState, ctx: SimContext, events: readonly InputEvent[],
  beatPlans?: BeatPlans,
): StepResult {
  const s = applyEvents(state, ctx, events);

  let next: GameState;
  let catchEffects: Effect[] = [];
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
    case "deathBeat":
      // Held: no input, no movement, no other timers.
      next = tickDeathBeat(s, ctx);
      break;
    case "playing": {
      const played = tickPlaying(s, ctx, beatPlans);
      next = played.state;
      catchEffects = played.effects;
      break;
    }
  }

  const finalized = finalizeHighScore(next, ctx);
  return {
    state: { ...finalized.state, tick: finalized.state.tick + 1 },
    effects: [...catchEffects, ...finalized.effects],
  };
}
