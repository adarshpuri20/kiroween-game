/**
 * Foot planting (G.3, Requirement 38.1, 38.2, 38.20, 38.23): world-anchored stance feet, swing trajectories and the
 * per-limb IK that fills `WalkPose.limb`. Pure, deterministic and allocation-free.
 *
 * Frames. The *body ground frame* has its origin at the actor root, forward +x and lateral +z (the heading frame of
 * `root.rotation.y = yaw`), in model units (scene metres over `factor`). A foot target is a point in that frame at
 * ground height. It is moved into the model frame by undoing the same shift, bob, roll and pitch that the walk writes
 * on `inner` (`p_heading = Rx(roll) Rz(pitch) p_model + (0, bobY, shiftZ)`), so lean and bob never move a planted foot.
 *
 * Stance: at touchdown the foot's nominal ground point becomes a scene anchor; every stance frame the target is that
 * anchor in the body frame, so the foot is world-fixed (on a straight path this is the stance rule `a(u) = S (beta/2 - u)`;
 * on a curve the lateral part is taken by hip abduction). Swing: a Hermite path from the lift-off point to the next
 * nominal touchdown. The nominal point follows the hip when the body leans (`hipU sin(pitch)`, `hipU sin(roll)`).
 * Turning step (task 15.5, turn-step.ts): a stance foot the yaw would carry past the abduction clamp lifts early and
 * re-plants at its nominal point; `MODE_TURN` is its state.
 *
 * Body drop. The walk's `bobY` is lowered by the hip rise of the lean (pitch and roll turn about the ground-level
 * origin, so a long body lifts its back hips) and by the reach guard (each stance foot within `GUARD_REACH` of its
 * two-bone leg), so the IK never clamps a stance leg. `drop` holds the total.
 *
 * All per-frame numbers live in typed arrays and inner calls pass only objects and integers: V8 boxes a double passed
 * to or returned from a call it does not inline, which would allocate every frame.
 */
import { ABDUCTION_MAX_RAD } from "../joints";
import { inContact, limbU } from "./gait-phase";
import { liftHeight, swingForward, swingLateral, swingParam } from "./foot-path";
import type { GaitProfile } from "./gait-profile";
import type { LegRig } from "./leg-rig";
import {
  HK_ANGLE, HK_F, HK_FOOT, HK_LF, HK_REACH, HK_TF, HK_TU, HK_U, hockTargetIO, IK_L1, IK_L2, IK_SHIN, IK_TF, IK_THIGH,
  IK_TU, twoBoneIO,
} from "./limb-ik";
import {
  anchorInBody, createPlantState, FR_AMP, FR_BOB, FR_CLEAR, FR_DT, FR_FACTOR, FR_PHASE, FR_PITCH, FR_ROLL, FR_SHIFT,
  FR_TURN, FR_X, FR_YAW, FR_YAWRATE, FR_Z, MODE_INIT, MODE_STANCE, MODE_SWING, MODE_TURN, setAnchor, T_CP, T_CR, T_SP,
  T_SR, T_SY, T_CY, type PlantState,
} from "./plant-state";
import { startTurnSteps, stepTurn, TURN_ACTIVE_RAD } from "./turn-step";

export {
  createPlantState, FR_AMP, FR_BOB, FR_CLEAR, FR_DT, FR_FACTOR, FR_PHASE, FR_PITCH, FR_ROLL, FR_SHIFT, FR_TURN, FR_X,
  FR_YAW, FR_YAWRATE, FR_Z,
};
export type { PlantState };

// Module-local bindings of the imported hot-path constant and functions, read once at load. Some module loaders (the
// Vitest one included) read an imported binding through a getter on every use; V8 then cannot inline the callee, and
// a double returned from a call it does not inline is boxed on the heap. Constant locals keep the calls inlinable.
const AB_MAX = ABDUCTION_MAX_RAD;
const uOf = limbU, isDown = inContact, swingS = swingParam, swingF = swingForward;
const swingZ = swingLateral, lift = liftHeight, hockIO = hockTargetIO, ikIO = twoBoneIO;
/** Toe-up tilt of a foot link at mid-swing (rad, proposal), times the eased amplitude. */
export const FOOT_SWING_TILT_RAD = 0.3;
/** The foot-link solve keeps the hock within this fraction of the full leg length. */
const HOCK_REACH = 0.999;
/** The reach guard keeps a two-bone stance leg within this fraction of its full length (a knee never locks straight). */
export const GUARD_REACH = 0.995;
/** Mid-swing hip-to-foot distance target below the shortest stance distance (fraction, proposal). */
export const SWING_TUCK = 0.04;

/**
 * Fills `limb[4k .. 4k+3]` (hip, knee, ankle, abduction) for every contact limb that has a leg, lowers
 * `frame[FR_BOB]` by the body drop, and updates the planting state. `epoch` is the walk state's epoch.
 */
export function plantFeet(ps: PlantState, p: GaitProfile, legs: LegRig, epoch: number, limb: Float32Array): void {
  const F = ps.frame, G = ps.trig;
  ps.clamped = 0;
  ps.drop[0] = 0; ps.drop[1] = 0;
  if (!(F[FR_FACTOR]! > 0)) return;
  if (ps.epoch !== epoch) { ps.mode.fill(MODE_INIT); ps.epoch = epoch; }
  G[T_SP] = Math.sin(F[FR_PITCH]!); G[T_CP] = Math.cos(F[FR_PITCH]!);
  G[T_SR] = Math.sin(F[FR_ROLL]!); G[T_CR] = Math.cos(F[FR_ROLL]!);
  G[T_SY] = Math.sin(F[FR_YAW]!); G[T_CY] = Math.cos(F[FR_YAW]!);
  hipRise(ps, p, legs);
  F[FR_BOB] = F[FR_BOB]! - ps.drop[1]!;
  for (let k = 0; k < p.contactLimbs; k++) if (legs.has[k]) stepLimb(ps, p, legs, k);
  startTurnSteps(ps, p, legs);
  reachGuard(ps, p, legs, MODE_STANCE);
  F[FR_BOB] = F[FR_BOB]! - ps.drop[0]!;
  ps.drop[0] = ps.drop[0]! + ps.drop[1]!;
  reachGuard(ps, p, legs, MODE_SWING);
  for (let k = 0; k < p.contactLimbs; k++) if (legs.has[k]) solveLimb(ps, legs, k, limb);
}

/**
 * Advances the stance, swing or turning-step state of limb `k` and writes its body-frame target into `target[4k ..]`.
 * Per-limb numbers live in `row` (u, nominal x, nominal z, swing s), and every call result is stored before any array
 * value is added to it, so no double stays live across a call (see the module note).
 */
function stepLimb(ps: PlantState, p: GaitProfile, legs: LegRig, k: number): void {
  const F = ps.frame, G = ps.trig, T = ps.target, R = ps.row;
  R[0] = uOf(p, k, F[FR_PHASE]!);
  R[1] = legs.contactF[k]! - legs.hipU[k]! * G[T_SP]!;
  R[2] = legs.latSign * legs.hipLat[k]! + F[FR_SHIFT]! + legs.hipU[k]! * G[T_SR]!;
  const contact = isDown(R[0]!, p.beta);
  let m = ps.mode[k]!;
  if (m === MODE_INIT) {
    ps.stanceMin[k] = Infinity; ps.stancePrev[k] = Infinity; ps.hold[k] = 0; ps.tau[k] = 0;
    if (contact) { T[4 * k] = R[1]! + p.strideM * (p.beta / 2 - R[0]!); T[4 * k + 2] = R[2]!; setAnchor(ps, k); m = MODE_STANCE; }
    else { ps.startX[k] = R[1]! - (p.beta * p.strideM) / 2; ps.startZ[k] = R[2]!; m = MODE_SWING; }
  } else if (m === MODE_STANCE && !contact && ps.hold[k] === 0 && !othersStepping(ps, p, legs, k)) {
    // (When othersStepping holds the lift-off, it sets `blocked`, so the stepping foot re-plants next frame.)
    anchorInBody(ps, k);
    ps.startX[k] = T[4 * k]!; ps.startZ[k] = T[4 * k + 2]!; m = MODE_SWING;
    ps.stancePrev[k] = ps.stanceMin[k]!;
  } else if (m === MODE_SWING && contact) {
    // Touchdown: the stance rule `stanceOffset` (foot-path.ts) written out, as this branch runs once per step and is
    // too cold for V8 to inline the call (the boxed return showed in the heap profile).
    T[4 * k] = R[1]! + p.strideM * (p.beta / 2 - R[0]!); T[4 * k + 2] = R[2]!;
    setAnchor(ps, k); m = MODE_STANCE;
    ps.stanceMin[k] = Infinity;
  } else if (m === MODE_TURN) {
    if (contact) ps.hold[k] = 0;
    const turning = F[FR_TURN]! > TURN_ACTIVE_RAD || F[FR_TURN]! < -TURN_ACTIVE_RAD;
    if (ps.tau[k]! >= 1 && !contact && !turning) {
      // The turn is over and the phase says swing: continue as a normal swing from where the foot is.
      ps.startX[k] = T[4 * k]!; ps.startZ[k] = T[4 * k + 2]!; m = MODE_SWING;
    } else {
      stepTurn(ps, p, legs, k, contact);
      if (ps.mode[k] === MODE_STANCE) anchorInBody(ps, k);
      return;
    }
  }
  if (contact) ps.hold[k] = 0;
  ps.mode[k] = m;
  T[4 * k + 3] = 0;
  if (m === MODE_STANCE) { anchorInBody(ps, k); T[4 * k + 1] = legs.contactU[k]!; return; }
  R[3] = swingS(R[0]!, p.beta);
  R[1] = R[1]! + (p.beta * p.strideM) / 2; // touchdown point
  T[4 * k] = swingF(ps.startX[k]!, R[1]!, p.strideM, p.beta, R[3]!);
  T[4 * k + 2] = swingZ(ps.startZ[k]!, R[2]!, R[3]!);
  T[4 * k + 1] = lift(F[FR_CLEAR]!, R[3]!);
  T[4 * k + 1] = T[4 * k + 1]! + legs.contactU[k]!;
  T[4 * k + 3] = R[3]!;
}

/**
 * True when a limb that limb `k` relies on for the contact rule is in a turning step (task 15.5): for Woody a foot of
 * the other diagonal pair (partner of slot k is 3 - k), for a biped the other leg. The phase lift-off of `k` then waits,
 * planted, until that step lands, so the feet are never all off the ground.
 */
function othersStepping(ps: PlantState, p: GaitProfile, legs: LegRig, k: number): boolean {
  for (let j = 0; j < p.contactLimbs; j++) {
    if (j === k || !legs.has[j] || (p.contactLimbs === 4 && j === 3 - k)) continue;
    if (ps.mode[j] === MODE_TURN) { ps.blocked = 1; return true; }
  }
  return false;
}

/**
 * Largest rise (model units, at least 0) of a contact hip above its rest height caused by the body pitch and roll
 * about the ground-level origin, into `drop[1]`. A long body such as Woody's would otherwise raise its back hips by
 * about 0.7 m at the full chase pitch and clamp them.
 */
function hipRise(ps: PlantState, p: GaitProfile, legs: LegRig): void {
  const G = ps.trig;
  let rise = 0;
  for (let k = 0; k < p.contactLimbs; k++) {
    if (!legs.has[k]) continue;
    const y = (legs.hipF[k]! * G[T_SP]! + legs.hipU[k]! * G[T_CP]!) * G[T_CR]! - legs.latSign * legs.hipLat[k]! * G[T_SR]!;
    const r = y - legs.hipU[k]!;
    if (r > rise) rise = r;
  }
  ps.drop[1] = rise;
}

/**
 * Mode 1 (stance legs): the reach guard, how far the body must drop so that every stance foot of a two-bone leg is
 * within `GUARD_REACH x (L1 + L2)` of its hip, into `drop[0]`. The hip's heading-frame position is exact (the same
 * pitch, roll, shift and bob the walk writes) and a drop is a pure vertical move, so the solve never clamps a stance
 * leg unless its foot is out of reach horizontally. Mode 2 (swing legs, after the drop): the swing tuck, which blends
 * the hip-to-foot distance towards (1 - SWING_TUCK) x the shortest distance of the last stance with weight
 * amp x sin^2(pi s) (0 at lift-off and touchdown), so the knee flexes most in swing (38.2), and keeps the swing foot
 * within reach. It only raises the swing foot. A leg with a foot link (Wolfy) takes up slack by lifting the heel
 * first, so its guard reach is the hip-to-toe limit (L1 + L2) x HOCK_REACH + Lf, and it gets no tuck. Limbs in a
 * turning step get no guard (their start point may be out of reach for a frame; they are off the ground).
 */
function reachGuard(ps: PlantState, p: GaitProfile, legs: LegRig, mode: 1 | 2): void {
  const F = ps.frame, G = ps.trig, T = ps.target;
  let drop = 0;
  for (let k = 0; k < p.contactLimbs; k++) {
    if (!legs.has[k] || ps.mode[k] !== mode) continue;
    const hf = legs.hipF[k]!, hu = legs.hipU[k]!, gz = legs.latSign * legs.hipLat[k]!;
    const x1 = hf * G[T_CP]! - hu * G[T_SP]!;
    const y1 = hf * G[T_SP]! + hu * G[T_CP]!;
    const hy = y1 * G[T_CR]! - gz * G[T_SR]! + F[FR_BOB]!;
    const hz = y1 * G[T_SR]! + gz * G[T_CR]! + F[FR_SHIFT]!;
    const dx = T[4 * k]! - x1;
    const dz = T[4 * k + 2]! - hz;
    // A foot link reaches the toe by lifting the heel: at most (L1 + L2) x HOCK_REACH + Lf from the hip.
    const lf = legs.footLen[k]!;
    const r = GUARD_REACH * (lf > 0 ? (legs.thighLen[k]! + legs.shinLen[k]!) * HOCK_REACH + lf : legs.thighLen[k]! + legs.shinLen[k]!);
    if (mode === MODE_SWING) {
      const dy = T[4 * k + 1]! - hy;
      const d0 = Math.sqrt(dx * dx + dy * dy + dz * dz);
      // The tuck is for two-bone legs; a foot link already flexes most in swing (it tilts the foot).
      const dT = lf > 0 ? d0 : ps.stancePrev[k]! * (1 - SWING_TUCK);
      const sn = Math.sin(Math.PI * T[4 * k + 3]!);
      const d1 = d0 > dT ? d0 - F[FR_AMP]! * sn * sn * (d0 - dT) : d0;
      const rr = d1 < r ? d1 : r;
      const w2 = rr * rr - dx * dx - dz * dz;
      const minY = hy - (w2 > 0 ? Math.sqrt(w2) : 0);
      if (T[4 * k + 1]! < minY) T[4 * k + 1] = minY;
      continue;
    }
    const v2 = r * r - dx * dx - dz * dz;
    const maxHy = T[4 * k + 1]! + (v2 > 0 ? Math.sqrt(v2) : 0);
    if (hy - maxHy > drop) drop = hy - maxHy;
  }
  if (mode === MODE_STANCE) ps.drop[0] = drop;
}

/** Solves limb `k` for its body-frame target and writes hip, knee, ankle and abduction into `limb[4k ..]`. */
function solveLimb(ps: PlantState, legs: LegRig, k: number, limb: Float32Array): void {
  const F = ps.frame, G = ps.trig, T = ps.target, io = ps.io;
  const bx = T[4 * k]!, s = T[4 * k + 3]!;
  const y1 = T[4 * k + 1]! - F[FR_BOB]!;
  const z1 = T[4 * k + 2]! - F[FR_SHIFT]!;
  const y2 = y1 * G[T_CR]! + z1 * G[T_SR]!;
  const z2 = -y1 * G[T_SR]! + z1 * G[T_CR]!;
  const tf = bx * G[T_CP]! + y2 * G[T_SP]! - legs.hipF[k]!;
  const tu0 = -bx * G[T_SP]! + y2 * G[T_CP]! - legs.hipU[k]!;
  const tl = legs.latSign * z2 - legs.hipLat[k]!;
  const swing = ps.mode[k] !== MODE_STANCE;
  if (!swing) {
    const d = Math.sqrt(tf * tf + tu0 * tu0 + tl * tl);
    if (d < ps.stanceMin[k]!) ps.stanceMin[k] = d;
  }
  const i = 4 * k;
  let ab = Math.atan2(tl, -tu0);
  ab = ab < -AB_MAX ? -AB_MAX : ab > AB_MAX ? AB_MAX : ab;
  limb[i + 3] = ab;
  // Only typed-array slots, `k`, `i` and objects are live across the two IK calls below (see the module note).
  io[IK_TF] = tf; io[IK_TU] = tu0 / Math.cos(ab);
  io[HK_ANGLE] = 0;
  if (legs.footLen[k]! > 0) {
    const sn = Math.sin(Math.PI * s);
    io[HK_TF] = io[IK_TF]!; io[HK_TU] = io[IK_TU]!; io[HK_LF] = legs.footLen[k]!;
    io[HK_FOOT] = legs.footRest[k]! + (swing ? FOOT_SWING_TILT_RAD * F[FR_AMP]! * sn * sn : 0);
    io[HK_REACH] = (legs.thighLen[k]! + legs.shinLen[k]!) * HOCK_REACH;
    hockIO(io);
    io[IK_TF] = io[HK_F]!; io[IK_TU] = io[HK_U]!;
  }
  io[IK_L1] = legs.thighLen[k]!; io[IK_L2] = legs.shinLen[k]!;
  if (ikIO(io)) ps.clamped++;
  limb[i] = io[IK_THIGH]! - legs.thighRest[k]!;
  limb[i + 1] = io[IK_SHIN]! - legs.shinRest[k]! - (io[IK_THIGH]! - legs.thighRest[k]!);
  limb[i + 2] = legs.footLen[k]! > 0 ? io[HK_ANGLE]! - legs.footRest[k]! - (io[IK_SHIN]! - legs.shinRest[k]!) : 0;
}
