// Per-monster leap memory and per-frame phase (characters-feel-world task 2.5). No scene, no GL, no Math.random.
// The slot remembers one wait for a release: when it started, when it ends, whether a frightened catch started it and
// where that catch was. Everything else is recomputed each frame from the sim state.
import { ticks, type GameConfig } from "../../config";
import type { GameState } from "../../sim/state";
import type { Vec3 } from "../world";
import type { CastlePlacement } from "./castle-placement";
import { leapAt, leapPosition, leapWindows, returnPosition, predictReleaseTick, type LeapPhase } from "./leap-arc";

export type LeapSlot = {
  phase: LeapPhase;
  /** Arc progress in [0, 1] while `leap` or `return`. */
  t: number;
  /** Arc position while `leap` or `return` (reused, never reallocated). */
  pos: Vec3;
  /** Horizontal direction of the current arc (end minus start), for the facing. */
  dx: number;
  dz: number;
  /** Predicted release tick of the current wait; -1 before the first wait. */
  rt: number;
  waitStart: number;
  epoch: number;
  caught: boolean;
  /** Street position of the frightened catch (return flight start); only valid when `hasFrom`. */
  from: Vec3;
  hasFrom: boolean;
  /** The monster was released in the previous frame. */
  wasReleased: boolean;
  /** Release tick and leap length of the last leap, kept after the release for the landing pulse; -1 when none. */
  landedRt: number;
  landedDur: number;
};

export type LeapMemory = { slots: LeapSlot[]; anyActive: boolean };

function createSlot(): LeapSlot {
  return {
    phase: "street", t: 0, pos: { x: 0, y: 0, z: 0 }, dx: 0, dz: 0, rt: -1, waitStart: 0, epoch: -1, caught: false,
    from: { x: 0, y: 0, z: 0 }, hasFrom: false, wasReleased: false, landedRt: -1, landedDur: 0,
  };
}

export function createLeapMemory(count = 4): LeapMemory {
  return { slots: Array.from({ length: count }, createSlot), anyActive: false };
}

/**
 * Sets `slot.phase`, `t`, `pos` for monster `i` at render time `ct` = `state.tick + alpha`.
 * `drawnPrev` is where the monster was drawn in the previous frame (the catch position when it was just caught).
 *
 * - Released: `street`. It is never `leap` or `return` once `released` is true, because the leap window ends at the
 *   predicted release tick.
 * - Not released and the Screen predicts a release: a new wait starts when the prediction or the reset epoch changes.
 *   A wait that starts with Den_Wait running after a released frame is a frightened catch (return flight).
 * - Not released on a held Screen (catch beat, stage cleared, game over): the last phase is kept, `inside` at first.
 */
export function stepLeapSlot(
  s: LeapSlot, state: GameState, i: number, config: GameConfig, placement: CastlePlacement, ct: number,
  reduceMotion: boolean, drawnPrev: Vec3,
): void {
  const m = state.monsters[i];
  if (m === undefined || m.released) {
    s.phase = "street";
    s.wasReleased = m !== undefined;
    s.epoch = state.resetEpoch;
    return;
  }
  const rt = predictReleaseTick(state, config, i);
  if (rt === null) {
    if (s.phase === "street") s.phase = "inside";
    s.wasReleased = false;
    return;
  }
  const sameEpoch = state.resetEpoch === s.epoch;
  if (rt !== s.rt || !sameEpoch) {
    const den = ticks(config, config.seconds.denWait);
    const caught = m.denWait > 0 && sameEpoch && (s.wasReleased || s.caught);
    if (caught && s.wasReleased) {
      s.from.x = drawnPrev.x; s.from.y = drawnPrev.y; s.from.z = drawnPrev.z;
      s.hasFrom = true;
    } else if (!caught) s.hasFrom = false;
    s.waitStart = caught ? state.tick - Math.max(0, den - 1 - m.denWait) : state.tick;
    s.caught = caught;
    s.rt = rt;
    s.epoch = state.resetEpoch;
    if (!sameEpoch) { s.landedRt = -1; s.landedDur = 0; }
  }
  s.wasReleased = false;
  const w = leapWindows(s.waitStart, s.rt, s.caught);
  const a = leapAt(w, ct, reduceMotion);
  s.phase = a.phase;
  s.t = a.t;
  if (a.phase === "leap") {
    s.landedRt = s.rt;
    s.landedDur = w.leapDur;
    const to = placement.denEntryScene;
    leapPosition(placement.position, to, placement.leapHeight, a.t, s.pos);
    s.dx = to.x - placement.position.x;
    s.dz = to.z - placement.position.z;
  } else if (a.phase === "return") {
    const from = s.hasFrom ? s.from : placement.denEntryScene;
    returnPosition(from, placement.position, placement.leapHeight, a.t, s.pos);
    s.dx = placement.position.x - from.x;
    s.dz = placement.position.z - from.z;
  }
}
