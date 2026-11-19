/**
 * Turning steps (task 15.5, G.3 "Turns", Requirement 38.1, 38.2, 38.23). At a sharp turn the body yaws about its root
 * faster than a planted foot can follow within the 0.5 rad hip abduction clamp, so the feet step instead of skating:
 *
 * - A stance foot that the yaw would carry past the abduction or reach limit within the look-ahead lifts early, but
 *   only while enough other feet stay down (a biped keeps one, Woody two).
 * - While a turn is under way, a swing foot is redirected the same way.
 * - A stepping foot (`MODE_TURN`) moves to its mid-stance point in the *turned frame* (the frame the body will have
 *   when the turn ends), and re-plants there as soon as it can reach it. Because that point is fixed in the final
 *   frame, the body turning towards it only brings it closer to the hip.
 *
 * Pure, deterministic, allocation-free: per-frame numbers live in the `PlantState` typed arrays.
 */
import { ABDUCTION_MAX_RAD } from "../joints";
import { MIN_CLEARANCE_FRAC, type GaitProfile } from "./gait-profile";
import type { LegRig } from "./leg-rig";
import {
  FR_BOB, FR_CLEAR, FR_DT, FR_STABLE, FR_TURN, FR_YAW, FR_YAWRATE, MODE_STANCE, MODE_SWING, MODE_TURN, setAnchor, T_SP, T_SR,
  type PlantState,
} from "./plant-state";

/** Duration of the lift of a turning step (s, proposal): two frames at 60 fps. */
export const TURN_STEP_S = 1 / 30;
/** A stepping foot that still cannot reach its turned point after this (s) re-plants anyway. */
export const TURN_STEP_MAX_S = 0.25;
/** A stance foot steps when its predicted abduction passes this (rad), under the 0.5 rad clamp. */
export const TURN_TRIGGER_RAD = 0.42;
/** A stepping foot may re-plant when its abduction at the turned point is at most this (rad). */
export const TURN_LAND_RAD = 0.46;
/** Reach limits (fraction of the full leg) for the step trigger and for the re-plant. */
export const TURN_REACH_FRAC = 0.9;
export const TURN_LAND_REACH_FRAC = 0.88;
/** The trigger looks this far ahead (s) along the current yaw rate. */
export const TURN_LOOKAHEAD_S = 0.1;
/**
 * Woody's look-ahead (s): about one turning step (TURN_STEP_S plus a frame). With 0.1 s the predicted yaw passed his
 * 0.5 rad re-plant lead, so a pair that had just re-planted lifted again at once while the other pair dragged.
 */
export const TURN_LOOKAHEAD_QUAD_S = 0.05;
/** Remaining yaw (rad) above which a turn counts as under way and swing feet are redirected. */
export const TURN_ACTIVE_RAD = 0.25;
/** Largest yaw (rad) by which the re-plant frame leads the body (proposal, about 46 degrees). */
export const TURN_STAGE_RAD = 0.8;
/**
 * Woody: his hips sit 4.3 m from the root (3.6 forward, 2.4 lateral), so a foot under its hip reaches about 0.41 rad of
 * abduction after 45 degrees of yaw. His re-plant frame leads by at most this (rad, about 29 degrees).
 */
export const TURN_STAGE_QUAD_RAD = 0.5;

if (TURN_TRIGGER_RAD >= ABDUCTION_MAX_RAD) throw new Error("turn trigger must stay under the abduction clamp");
const TRIG_TAN = Math.tan(TURN_TRIGGER_RAD), LAND_TAN = Math.tan(TURN_LAND_RAD);
const STEP_INV = 1 / TURN_STEP_S;
/** A swing foot redirected into the turned frame is already in the air: two frames at 60 fps (s, proposal). */
export const TURN_REDIRECT_S = 1 / 30;
const REDIRECT_INV = 1 / TURN_REDIRECT_S;
const DEFAULT_DT_S = 1 / 60;
const TAU = Math.PI * 2;

/**
 * True when body-frame point (x, z) in `row[1]`, `row[2]`, turned by `range[0]` (rad) about the root, is within the
 * abduction limit `range[1]` (a tangent) and the reach fraction `range[2]` of limb `k`. The numbers are passed in the
 * typed array, not as arguments, so no double is boxed per frame (see foot-plant.ts).
 */
function inRange(ps: PlantState, legs: LegRig, k: number): boolean {
  const F = ps.frame, R = ps.row, Q = ps.range;
  const tanLimit = Q[1]!, reach = Q[2]!;
  const c = Math.cos(Q[0]!), s = Math.sin(Q[0]!);
  const bx = R[1]! * c - R[2]! * s;
  const bz = R[2]! * c + R[1]! * s;
  const tl = legs.latSign * bz - legs.hipLat[k]!;
  const tf = bx - legs.hipF[k]!;
  const hh = legs.hipU[k]! + F[FR_BOB]! - legs.contactU[k]!;
  const h = hh > 0.05 ? hh : 0.05;
  if ((tl < 0 ? -tl : tl) > tanLimit * h) return false;
  // Horizontal reach: the reach guard lowers the body for the vertical part, so the horizontal distance is the limit.
  const L = (legs.thighLen[k]! + legs.shinLen[k]! + legs.footLen[k]!) * reach;
  return tf * tf + tl * tl <= L * L;
}

/**
 * Writes the re-plant point of limb `k` in the turned frame, as current body-frame (x, z), into `row[1]`, `row[2]`.
 * `row[0]` holds the limb's cycle position u. In its stance phase the point is the stance rule's `S (beta/2 - u)`;
 * in its swing phase the foot would stay down for `D = 1 - u + beta` cycles if it landed now, so the point is `S D / 2`
 * ahead and the stance stays centred on the hip.
 */
function turnedPoint(ps: PlantState, p: GaitProfile, legs: LegRig, k: number): void {
  const F = ps.frame, G = ps.trig, R = ps.row;
  const u = R[0]!;
  const fwd = u < p.beta ? p.strideM * (p.beta / 2 - u) : (p.strideM * (1 - u + p.beta)) / 2;
  const nx = legs.contactF[k]! - legs.hipU[k]! * G[T_SP]! + fwd;
  const nz = legs.latSign * legs.hipLat[k]! + legs.hipU[k]! * G[T_SR]!;
  // The re-plant frame is at most TURN_STAGE_RAD ahead of the body, so over a 90 degree turn a planted foot is never
  // more than about 45 degrees off the body's frame (planted at 0, at the half-way frame, or at the end).
  // Woody (task 15.5): the frame is fixed in the world when the step begins (`stageYaw`), so the body turning towards
  // it brings the point into reach. Recomputed each frame it stayed 0.5 rad ahead of the body and out of reach until
  // the turn was nearly over, while the planted pair dragged at the abduction clamp.
  // Wrapped inline (no call returning a double, see foot-plant.ts on boxed numbers).
  let r = F[FR_TURN]!;
  if (p.contactLimbs === 4) {
    r = (ps.stageYaw[k]! - F[FR_YAW]!) % TAU;
    if (r > Math.PI) r -= TAU;
    else if (r < -Math.PI) r += TAU;
  }
  const st = p.contactLimbs === 4 ? TURN_STAGE_QUAD_RAD : TURN_STAGE_RAD;
  const d = r > st ? st : r < -st ? -st : r;
  const c = Math.cos(d), s = Math.sin(d);
  R[1] = nx * c + nz * s;
  R[2] = -nx * s + nz * c;
}

/** Starts a turning step of limb `k` from its current body-frame target; `redirect` 1 = a swing foot redirected. */
function begin(ps: PlantState, legs: LegRig, k: number, redirect: 0 | 1): void {
  const T = ps.target, F = ps.frame;
  const r = F[FR_TURN]!;
  const st = TURN_STAGE_QUAD_RAD;
  ps.stageYaw[k] = F[FR_YAW]! + (r > st ? st : r < -st ? -st : r); // read by Woody only (turnedPoint)
  ps.rate[k] = redirect ? REDIRECT_INV : STEP_INV;
  ps.startX[k] = T[4 * k]!;
  ps.startZ[k] = T[4 * k + 2]!;
  ps.startY[k] = T[4 * k + 1]! - legs.contactU[k]!;
  ps.tau[k] = 0;
  ps.mode[k] = MODE_TURN;
  ps.turnSteps++;
}

/**
 * One frame of a turning step of limb `k` (called from `stepLimb` in place of the stance or swing rule). Writes the
 * body-frame target and, when the foot re-plants, switches the limb to stance (held until its phase says stance).
 */
export function stepTurn(ps: PlantState, p: GaitProfile, legs: LegRig, k: number, contact: boolean): void {
  const F = ps.frame, T = ps.target, R = ps.row;
  ps.tau[k] = ps.tau[k]! + (F[FR_DT]! > 0 ? F[FR_DT]! : DEFAULT_DT_S) * ps.rate[k]!;
  turnedPoint(ps, p, legs, k);
  const t = ps.tau[k]! < 1 ? ps.tau[k]! : 1;
  // Re-plant when the step is done and the point is in range, and either the phase says stance or another foot needs
  // to step (the contact rule). A foot that cannot reach its point after TURN_STEP_MAX_S re-plants anyway.
  // While the body still turns towards the point, its abduction only falls after the landing, so landing is safe.
  const turning = F[FR_TURN]! > TURN_ACTIVE_RAD || F[FR_TURN]! < -TURN_ACTIVE_RAD;
  // No re-plant on a frame where the target facing itself jumped (the corner of the interpolated path): the turned
  // frame is not settled yet.
  const wanted = F[FR_STABLE]! > 0 && (contact || turning || ps.needStep > 0);
  ps.ready[k] = 0;
  const Q = ps.range;
  Q[0] = 0; Q[1] = LAND_TAN; Q[2] = TURN_LAND_REACH_FRAC;
  if (t >= 1 && ((wanted && inRange(ps, legs, k)) || ps.tau[k]! >= TURN_STEP_MAX_S * ps.rate[k]!)) {
    T[4 * k] = R[1]!; T[4 * k + 2] = R[2]!; T[4 * k + 3] = 0;
    if (p.contactLimbs === 4) {
      // Woody lands a diagonal pair together (landPairs), so the trot pattern holds through the turn.
      ps.ready[k] = contact ? 2 : 1;
      T[4 * k + 1] = legs.contactU[k]! + MIN_CLEARANCE_FRAC * p.legLenM;
      return;
    }
    land(ps, legs, k, contact);
    return;
  }
  const e = t * t * (3 - 2 * t);
  T[4 * k] = ps.startX[k]! + (R[1]! - ps.startX[k]!) * e;
  T[4 * k + 2] = ps.startZ[k]! + (R[2]! - ps.startZ[k]!) * e;
  const sn = Math.sin(Math.PI * t);
  const floor = MIN_CLEARANCE_FRAC * p.legLenM;
  const y = (1 - e) * ps.startY[k]! + F[FR_CLEAR]! * sn * sn;
  T[4 * k + 1] = legs.contactU[k]! + (t >= 1 || y < floor ? (y > floor ? y : floor) : y);
  T[4 * k + 3] = t;
}

/** Re-plants limb `k` at its body-frame target (already written), held until its phase says stance. */
function land(ps: PlantState, legs: LegRig, k: number, contact: boolean): void {
  ps.target[4 * k + 1] = legs.contactU[k]!;
  setAnchor(ps, k);
  ps.mode[k] = MODE_STANCE;
  ps.hold[k] = contact ? 0 : 1;
  ps.stanceMin[k] = Infinity;
  ps.ready[k] = 0;
}

/** Woody's diagonal partner: front-left 0 with back-right 3, front-right 1 with back-left 2. */
const partner = (k: number): number => 3 - k;

/**
 * Woody: lands every ready foot whose diagonal partner is ready too, or is not stepping (so a pair never waits on a
 * foot that is down or in a normal swing). Called after every limb has stepped.
 */
function landPairs(ps: PlantState, p: GaitProfile, legs: LegRig): void {
  for (let k = 0; k < p.contactLimbs; k++) {
    if (!ps.ready[k]) continue;
    const j = partner(k);
    if (legs.has[j] && ps.mode[j] === MODE_TURN && !ps.ready[j]) continue;
    land(ps, legs, k, ps.ready[k] === 2);
  }
}

/**
 * Called after every limb has stepped. Redirects swing feet while a turn is under way, and starts a turning step on
 * each stance foot that will leave its range, as far as the contact rule allows (a biped keeps one foot down, Woody
 * two, and Woody steps a diagonal pair together). Counts the steps in `ps.turnSteps`.
 */
export function startTurnSteps(ps: PlantState, p: GaitProfile, legs: LegRig): void {
  const F = ps.frame, T = ps.target, R = ps.row;
  const turning = F[FR_TURN]! > TURN_ACTIVE_RAD || F[FR_TURN]! < -TURN_ACTIVE_RAD;
  const quad = p.contactLimbs === 4;
  if (quad) landPairs(ps, p, legs);
  let down = 0;
  for (let k = 0; k < p.contactLimbs; k++) {
    if (!legs.has[k]) continue;
    if (ps.mode[k] === MODE_STANCE) down++;
    else if (turning && ps.mode[k] === MODE_SWING) begin(ps, legs, k, 1);
  }
  const minDown = p.contactLimbs === 4 ? 2 : 1;
  const w = F[FR_YAWRATE]! * (quad ? TURN_LOOKAHEAD_QUAD_S : TURN_LOOKAHEAD_S);
  const d = F[FR_TURN]!;
  // Look ahead along the yaw rate, but never past the end of the turn.
  const Q = ps.range;
  Q[0] = d > 0 ? (w > 0 ? (w < d ? w : d) : 0) : d < 0 ? (w < 0 ? (w > d ? w : d) : 0) : w;
  Q[1] = TRIG_TAN; Q[2] = TURN_REACH_FRAC;
  // A phase lift-off held back this frame (foot-plant.ts othersStepping) asks the stepping feet to re-plant next frame.
  ps.needStep = ps.blocked;
  ps.blocked = 0;
  if (quad) { liftPairs(ps, legs, down); return; }
  for (let k = 0; k < p.contactLimbs; k++) {
    if (!legs.has[k] || ps.mode[k] !== MODE_STANCE) continue;
    R[1] = T[4 * k]!; R[2] = T[4 * k + 2]!;
    if (inRange(ps, legs, k)) continue;
    // Blocked by the contact rule: ask a stepping foot to re-plant early (next frame) so this one can go.
    if (down <= minDown) { ps.needStep = 1; continue; }
    ps.stancePrev[k] = ps.stanceMin[k]!;
    ps.hold[k] = 0;
    begin(ps, legs, k, 0);
    down--;
  }
}

/** True when stance limb `k` stays within the trigger limits over the look-ahead (`range`, set by the caller). */
function holds(ps: PlantState, legs: LegRig, k: number): boolean {
  const T = ps.target, R = ps.row;
  R[1] = T[4 * k]!; R[2] = T[4 * k + 2]!;
  return inRange(ps, legs, k);
}

/**
 * Woody: a diagonal pair that is down and will leave its range lifts together, while the other two feet stay down
 * (at least two feet in contact). A single stance foot whose partner is not down lifts alone under the same rule.
 */
function liftPairs(ps: PlantState, legs: LegRig, down: number): void {
  for (let k = 0; k < 2; k++) {
    const j = partner(k);
    const ks = legs.has[k] && ps.mode[k] === MODE_STANCE;
    const js = legs.has[j] && ps.mode[j] === MODE_STANCE;
    if (!ks && !js) continue;
    if ((!ks || holds(ps, legs, k)) && (!js || holds(ps, legs, j))) continue;
    const n = (ks ? 1 : 0) + (js ? 1 : 0);
    if (down - n < 2) { ps.needStep = 1; continue; }
    if (ks) { ps.stancePrev[k] = ps.stanceMin[k]!; ps.hold[k] = 0; begin(ps, legs, k, 0); }
    if (js) { ps.stancePrev[j] = ps.stanceMin[j]!; ps.hold[j] = 0; begin(ps, legs, j, 0); }
    down -= n;
  }
}
