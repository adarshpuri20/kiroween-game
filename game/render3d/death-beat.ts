// Death beat look (characters-feel-world M3, task 3.7): pure maths for the catch beat. Renderer only: it reads the
// sim state and never changes it. The beat is `config.seconds.deathBeat` long; the sim holds every actor still.
//
// Timeline of a normal beat (60 ticks): a hit-stop of HIT_STOP_TICKS (nothing moves, no grey yet), then Woody's caught
// squash and the fade to grey over GREY_IN_S. Colour returns over GREY_OUT_S once the screen leaves the beat (the
// countdown starts). Game over stays grey under the HTML banner. Reduce_Motion: no hit-stop, no nudge, no fade (the
// grey is a static state), no squash.
import { ticks, type GameConfig } from "../config";
import type { GameState, Screen } from "../sim/state";
import { caughtPose } from "./characters/anim";
import { VIGNETTE_MAX_ALPHA } from "./vignette";

/** Hit-stop length in ticks: 100 ms at 60 ticks per second. Never more than HIT_STOP_MAX_MS. */
export const HIT_STOP_TICKS = 6;
export const HIT_STOP_MAX_MS = 150;
/** Seconds to fade to grey, and to bring the colour back. */
export const GREY_IN_S = 0.4;
export const GREY_OUT_S = 0.35;
/** A frame gap longer than this is a pause or tab switch: the fade jumps to its target. */
export const FADE_MAX_DT_S = 0.25;
/** Vignette alpha at full grey (design M3). */
export const DEATH_VIGNETTE_ALPHA = 0.6;
/** Camera nudge: this many metres, for NUDGE_TICKS ticks (one tick each way). */
export const NUDGE_M = 0.5;
export const NUDGE_TICKS = 2;

export type DeathFx = {
  /** Linear fade level in [0, 1]. */
  level: number;
  /** Eased grey amount in [0, 1]: the value the grade pass reads (`uGrey`). */
  grey: number;
  /** Vignette maximum alpha: 0.55 normally, 0.6 at full grey. */
  vignetteAlpha: number;
  /** Camera nudge in metres along Scene_Space x this frame (0 when none). */
  nudgeM: number;
  lastT: number;
  ready: boolean;
};

export function createDeathFx(): DeathFx {
  return { level: 0, grey: 0, vignetteAlpha: VIGNETTE_MAX_ALPHA, nudgeM: 0, lastT: 0, ready: false };
}

/** True on the screens where the actors stay still: the catch beat and game over. */
export function isHeldScreen(screen: Screen): boolean {
  return screen === "deathBeat" || screen === "gameOver";
}

/** Length of the beat in ticks (at least 1, as the sim uses). */
export function beatTicks(config: GameConfig): number {
  return Math.max(1, ticks(config, config.seconds.deathBeat));
}

/** Ticks since the beat began, with the frame fraction; 0 outside `deathBeat`. In [0, beatTicks]. */
export function beatElapsedTicks(state: GameState, alpha: number, config: GameConfig): number {
  if (state.screen !== "deathBeat") return 0;
  const total = beatTicks(config);
  const a = Number.isFinite(alpha) ? Math.min(1, Math.max(0, alpha)) : 0;
  return Math.min(total, Math.max(0, total - state.timers.deathBeat + a));
}

/** Beat progress in [0, 1] (0 outside the beat). */
export function beatProgress(state: GameState, alpha: number, config: GameConfig): number {
  return state.screen === "deathBeat" ? beatElapsedTicks(state, alpha, config) / beatTicks(config) : 0;
}

/** Hit-stop length in ticks: none under Reduce_Motion. */
export function hitStopTicks(reduceMotion: boolean): number {
  return reduceMotion ? 0 : HIT_STOP_TICKS;
}

/** Hit-stop length in milliseconds (0 under Reduce_Motion). */
export function hitStopMs(config: GameConfig, reduceMotion: boolean): number {
  return (hitStopTicks(reduceMotion) / config.tickRate) * 1000;
}

/** 1 while the screen should be grey: after the hit-stop in the beat, and on game over. Else 0. */
export function greyTarget(state: GameState, elapsedTicks: number, reduceMotion: boolean): number {
  if (state.screen === "gameOver") return 1;
  if (state.screen !== "deathBeat") return 0;
  return elapsedTicks >= hitStopTicks(reduceMotion) ? 1 : 0;
}

/**
 * One step of the fade level towards `target`. Linear in time (`GREY_IN_S` up, `GREY_OUT_S` down).
 * Reduce_Motion and a frame gap over `FADE_MAX_DT_S` return the target; a zero gap (idle redraw) returns `level`.
 */
export function stepGreyLevel(level: number, target: number, dt: number, reduceMotion: boolean): number {
  if (reduceMotion || !Number.isFinite(dt) || dt > FADE_MAX_DT_S || dt < 0) return target;
  if (dt === 0) return level;
  const rate = target > level ? 1 / GREY_IN_S : 1 / GREY_OUT_S;
  const step = rate * dt;
  return target > level ? Math.min(target, level + step) : Math.max(target, level - step);
}

/** Smoothstep ease of the fade level, so the grey eases in and out. */
export function easeGrey(level: number): number {
  const t = Math.min(1, Math.max(0, level));
  return t * t * (3 - 2 * t);
}

/** Camera nudge in metres: +0.5 for the first tick of the beat, -0.5 for the second, then 0. 0 under Reduce_Motion. */
export function cameraNudge(state: GameState, elapsedTicks: number, reduceMotion: boolean): number {
  if (reduceMotion || state.screen !== "deathBeat" || elapsedTicks >= NUDGE_TICKS) return 0;
  return elapsedTicks < NUDGE_TICKS / 2 ? NUDGE_M : -NUDGE_M;
}

/** Woody's X scale from `caughtPose`, driven by the beat after the hit-stop. 1 outside the beat. */
export function woodyCaughtScaleX(state: GameState, elapsedTicks: number, reduceMotion: boolean): number {
  if (state.screen !== "deathBeat") return 1;
  const t = Math.max(0, elapsedTicks - hitStopTicks(reduceMotion));
  return caughtPose(t, reduceMotion).boneDeltas.body?.sx ?? 1;
}

/**
 * Per-frame update: steps the fade, sets the vignette alpha and the nudge, and squashes Woody's body.
 * Call after Woody's inner scale was set for the frame. `tSec` is the render time.
 */
export function updateDeathFx(
  fx: DeathFx, woodyInner: { scale: { x: number } }, state: GameState, alpha: number, config: GameConfig,
  tSec: number, reduceMotion: boolean,
): void {
  const elapsed = beatElapsedTicks(state, alpha, config);
  const target = greyTarget(state, elapsed, reduceMotion);
  const dt = fx.ready ? tSec - fx.lastT : 0;
  // First frame: start at the target unless the beat has only just begun (then the fade runs from 0).
  fx.level = fx.ready ? stepGreyLevel(fx.level, target, dt, reduceMotion) : reduceMotion || state.screen === "gameOver" ? target : 0;
  fx.lastT = tSec;
  fx.ready = true;
  fx.grey = reduceMotion ? fx.level : easeGrey(fx.level);
  fx.vignetteAlpha = VIGNETTE_MAX_ALPHA + (DEATH_VIGNETTE_ALPHA - VIGNETTE_MAX_ALPHA) * fx.grey;
  fx.nudgeM = cameraNudge(state, elapsed, reduceMotion);
  woodyInner.scale.x *= woodyCaughtScaleX(state, elapsed, reduceMotion);
}
