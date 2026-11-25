// Leap arc maths and release prediction (characters-feel-world task 2.5, Requirements 19.3 to 19.9, 21.1 to 21.6).
// Pure: no scene, no GL, no Math.random. The arc is render-only; the sim keeps the monster at `maze.den` throughout.
import { ticks, type GameConfig } from "../../config";
import { releaseAt } from "../../sim/release";
import type { GameState } from "../../sim/state";
import type { Vec3 } from "../world";

/** Ticks of the leap from the castle to the Den_Entry. The arc ends on the tick `released` flips true. */
export const LEAP_DURATION_TICKS = 60;
/** Ticks of the return flight from the catch position to the castle (shortened when it does not fit in Den_Wait). */
export const RETURN_DURATION_TICKS = 90;
/** Arc progress from which the landing beat starts (Requirement 19.3). */
export const LANDING_T = 0.98;
/** Ticks the landing pulse takes to fade after the landing. */
export const LANDING_BEAT_TICKS = 24;
/** Disc scale at the peak of the landing pulse. */
export const LANDING_PEAK_SCALE = 1.6;

/**
 * Where a monster is drawn: `street` (released, normal placement), `inside` (waiting in the castle, nothing drawn),
 * `return` (flying from the catch position to the castle), `leap` (flying from the castle to the Den_Entry).
 */
export type LeapPhase = "street" | "inside" | "return" | "leap";

/** True while a monster flies (leap or return flight): it is over empty space, so no ground disc, pool or blob. */
export function isAirborne(phase: LeapPhase | undefined): boolean {
  return phase === "leap" || phase === "return";
}

const clamp01 = (x: number): number => (x > 0 ? (x < 1 ? x : 1) : 0);

/**
 * Path from `start` to `end`: x and z linear in `t`; y is ONE parabola through start, apex and end whose maximum is
 * exactly `P = max(peakY, start.y, end.y)` (orchestrator decision 2026-11-24, "peak above the castle": the monster
 * rises, then dives). With a = sqrt(P - start.y), b = sqrt(P - end.y): `t* = a / (a + b)`, `k = (a + b)^2`,
 * `y(t) = P - k (t - t*)^2`. If a + b is 0 the path is flat at P. `t` is clamped to [0, 1]; t = 0 and t = 1 return the
 * endpoints exactly. Writes into `out` when given (no allocation).
 */
export function leapPosition(start: Vec3, end: Vec3, peakY: number, t: number, out: Vec3 = { x: 0, y: 0, z: 0 }): Vec3 {
  const s = clamp01(t);
  const peak = Math.max(peakY, start.y, end.y);
  const a = Math.sqrt(peak - start.y);
  const b = Math.sqrt(peak - end.y);
  out.x = start.x + (end.x - start.x) * s;
  out.z = start.z + (end.z - start.z) * s;
  if (s <= 0) out.y = start.y;
  else if (s >= 1) out.y = end.y;
  else if (a + b === 0) out.y = peak;
  else {
    const d = s - a / (a + b);
    out.y = peak - (a + b) * (a + b) * d * d;
  }
  return out;
}

/** Exponent of the rise-first horizontal profile of the return flight (Forest, gate H; recorded value). */
export const RETURN_PROFILE_P = 2.3;

/**
 * Return flight (street to castle): y is the same peak-through parabola as `leapPosition` (in `t`), but x and z follow
 * `start + (end - start) * t^p` with p = RETURN_PROFILE_P, so the monster climbs first and then sweeps across.
 */
export function returnPosition(start: Vec3, end: Vec3, peakY: number, t: number, out: Vec3 = { x: 0, y: 0, z: 0 }): Vec3 {
  leapPosition(start, end, peakY, t, out);
  const h = Math.pow(clamp01(t), RETURN_PROFILE_P);
  out.x = start.x + (end.x - start.x) * h;
  out.z = start.z + (end.z - start.z) * h;
  return out;
}

/**
 * Progress of an arc that starts at `startTick` and lasts `durationTicks`, in [0, 1] (fractional ticks allowed).
 * Reduce_Motion, or a duration that is not positive, gives 1 (no arc, the monster is at its end point).
 */
export function leapT(startTick: number, currentTick: number, durationTicks: number, reduceMotion = false): number {
  if (reduceMotion || !(durationTicks > 0)) return 1;
  return clamp01((currentTick - startTick) / durationTicks);
}

/**
 * The tick of the first Game_State in which monster `i` has `released` true, or null when it is already released, the
 * monster does not exist, or the Screen does not predict one (catch beat, stage cleared, game over).
 *
 * Derived from `step.ts` and `release.ts`. A `playing` Tick releases the monster at its start when `timers.grace` is 0,
 * its `denWait` is 0 and `releaseClock >= releaseAt(config, i)`; at its end `grace` and `denWait` drop by one (to 0) and
 * the clock gains one only if `grace` was 0 at the start. After `n` Ticks the clock is `c + max(0, n - g)`, so the release
 * Tick is the first `n >= max(d, g + max(0, releaseAt - c))`; the released state is the one after that Tick, `+ 1`.
 * Grace and the clock gap ADD (the clock does not run during Grace); `denWait` runs alongside, so it only matters when
 * it is the larger. During the countdown, `countdown` Ticks pass first and then Grace starts at its full length.
 */
export function predictReleaseTick(state: GameState, config: GameConfig, i: number): number | null {
  const m = state.monsters[i];
  if (m === undefined || m.released) return null;
  let lead = 0;
  let grace = state.timers.grace;
  if (state.screen === "countdown") {
    lead = Math.max(1, state.timers.countdown);
    grace = ticks(config, config.seconds.grace);
  } else if (state.screen !== "playing" && state.screen !== "paused") {
    return null;
  }
  const clockGap = Math.max(0, releaseAt(config, i) - state.releaseClock);
  return state.tick + lead + Math.max(m.denWait, grace + clockGap) + 1;
}

/** The time budget of one wait for a release: the return flight (after a catch) and the leap. */
export type LeapWindows = { waitStart: number; releaseTick: number; returnDur: number; leapDur: number };

/**
 * The leap gets the last `LEAP_DURATION_TICKS` before `releaseTick` (fewer when less time remains); a return flight,
 * for a frightened catch only, takes `RETURN_DURATION_TICKS` from `waitStart` or whatever is left before the leap.
 * The arc never ends after `releaseTick`.
 */
export function leapWindows(waitStart: number, releaseTick: number, caught: boolean): LeapWindows {
  const room = Math.max(0, releaseTick - waitStart);
  const leapDur = Math.min(LEAP_DURATION_TICKS, room);
  const returnDur = caught ? Math.min(RETURN_DURATION_TICKS, room - leapDur) : 0;
  return { waitStart, releaseTick, returnDur, leapDur };
}

/** What a waiting (not yet released) monster is doing at render time `ct` = `state.tick + alpha`. */
export type LeapAt = { phase: "inside" | "return" | "leap"; t: number };

/** Reduce_Motion: always `inside` (the monster appears at the Den_Entry when released, Requirements 19.7, 21.6). */
export function leapAt(w: LeapWindows, ct: number, reduceMotion: boolean): LeapAt {
  if (reduceMotion) return { phase: "inside", t: 0 };
  if (w.leapDur > 0 && ct >= w.releaseTick - w.leapDur) {
    return { phase: "leap", t: leapT(w.releaseTick - w.leapDur, ct, w.leapDur) };
  }
  if (w.returnDur > 0 && ct >= w.waitStart && ct < w.waitStart + w.returnDur) {
    return { phase: "return", t: leapT(w.waitStart, ct, w.returnDur) };
  }
  return { phase: "inside", t: 0 };
}

/**
 * Scale of the monster's Den_Entry disc for the landing beat: 1 until arc progress reaches `LANDING_T`, rising to
 * `LANDING_PEAK_SCALE` at the release tick, then back to 1 over `LANDING_BEAT_TICKS`. 1 when there was no leap
 * (`leapDur` 0) or under Reduce_Motion.
 */
export function landingScale(ct: number, releaseTick: number, leapDur: number, reduceMotion: boolean): number {
  if (reduceMotion || !(leapDur > 0)) return 1;
  const lead = (1 - LANDING_T) * leapDur;
  const d = ct - releaseTick;
  if (d < -lead || d >= LANDING_BEAT_TICKS) return 1;
  const p = d < 0 ? 1 + d / lead : 1 - d / LANDING_BEAT_TICKS;
  return 1 + (LANDING_PEAK_SCALE - 1) * p;
}
