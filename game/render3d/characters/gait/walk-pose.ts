/**
 * `stepWalkPose`: the Walk_Pose of one actor for one frame (G.2, Requirement 38). Pure and deterministic.
 * With a `LegRig` (task 15.3) it also plants the feet and fills `out.limb` by IK (foot-plant.ts), and lowers `bobY` by
 * the body drop the planting needs; without one, `out.limb` stays 0.
 */
import { GAIT_MAX_DT_S, advancePhase, isTeleport, writeContacts } from "./gait-phase";
import {
  BK_ACTOR, BK_AMP, BK_BOB, BK_BREATH, BK_DEN, BK_PHASE, BK_REST, BK_RM, BK_TICK, BK_WRAP, BODY_SLOTS, bobInto, breathInto,
  chasePitch, easeToward, easedAmp, rollAngle, secondaryAngle, shiftOffset, smoothstep01, TURN_TAU_S, twistAngle,
} from "./body-motion";
import {
  MIN_CLEARANCE_FRAC, MOVING_MPS, PITCH_RISE_FRAC, PITCH_SCALE, REDUCE_MOTION_SCALE, GAIT_ACTORS, type GaitProfile,
} from "./gait-profile";
import {
  createPlantState, FR_AMP, FR_BOB, FR_CLEAR, FR_DT, FR_FACTOR, FR_PHASE, FR_PITCH, FR_ROLL, FR_SHIFT, FR_X, FR_YAW,
  FR_TURN, FR_YAWRATE, FR_Z, plantFeet, type PlantState,
} from "./foot-plant";
import { FR_STABLE, MODE_STANCE } from "./plant-state";
import { writeHem } from "./hem";
import type { LegRig } from "./leg-rig";

export type WalkForm = "active" | "frightened" | "frightenedFlash" | "den";

export type WalkInput = {
  /** World ground distance since the last frame (advanceTravel's step); -1 on a teleport or the first frame. */
  stepM: number;
  /** Frame gap in seconds. A gap of 0 or over `GAIT_MAX_DT_S` holds the eased state. */
  dtSec: number;
  /** Smoothed render speed (m/s). */
  speedMps: number;
  /** Inner scale: world = model x factor. */
  factor: number;
  /** Rendered yaw (rad). */
  yaw: number;
  form: WalkForm;
  /** Death beat or game over. */
  held: boolean;
  reduceMotion: boolean;
  /** Sim tick, used for idle breathing only. */
  tick: number;
  /** Scene position of the actor root. Optional: when missing the walk dead-reckons it from `stepM` and `yaw`. */
  x?: number;
  z?: number;
  /**
   * The yaw the follower is turning towards (the sim facing). Optional: when missing the turning steps predict the
   * rest of a turn from the yaw rate. Never written back: the walk does not change the root yaw.
   */
  turnYaw?: number;
};

export type WalkState = {
  /** Gait_Phase in cycles (the same quantity as `Travel.cycles`). */
  phase: number;
  /** Moving blend in [0, 1], eased linearly over 0.25 s. */
  blend: number;
  /** Swing clearance gate in [0, 1]. */
  liftGate: number;
  lastYaw: number;
  /** Smoothed yaw change per second. */
  turnRate: number;
  seen: boolean;
  /** Increases on every teleport and on the first frame: the stance feet are re-anchored (15.3 reads it). */
  epoch: number;
  /** Foot planting state (15.3). */
  plant: PlantState;
  /** Target facing of the last frame (the turning steps check it is settled). */
  lastTurnYaw: number;
  /** Scratch slots of the body-motion helpers (body-motion.ts `BK_*`): numbers cross calls here, never as boxed doubles. */
  body: Float64Array;
};

export type WalkPose = {
  /** 4 limbs x [hip, knee, ankle, abduction] in radians, deltas from the rest pose. Written when `stepWalkPose` gets a LegRig. */
  limb: Float32Array;
  /** `inner.position.y` in model units, at most 0. */
  bobY: number;
  /** `inner.position.z` in model units. */
  shiftZ: number;
  /** `inner.rotation.z`: chase pitch. */
  pitch: number;
  /** `inner.rotation.x`: turn lean. */
  roll: number;
  /** Shoulders against hips, rad. */
  twist: number;
  /** Hem or wrap lag, rad. */
  secondary: number;
  /** Swing clearance in model units: `Lmin + (Lc - Lmin) x liftGate`, scaled by 0.4 above the floor under Reduce_Motion. */
  clearance: number;
  /** Copy of the state phase, for tests and the harness. */
  phase: number;
  /** Eased amplitude of the channels, `smoothstep(blend)` times 0.4 under Reduce_Motion. */
  amp: number;
  /** Per limb 1 = Foot_Contact. */
  contact: Uint8Array;
};

export function createWalkState(): WalkState {
  return { phase: 0, blend: 0, liftGate: 0, lastYaw: 0, turnRate: 0, seen: false, epoch: 0, plant: createPlantState(), lastTurnYaw: 0,
    body: new Float64Array(BODY_SLOTS),
  };
}

export function createWalkPose(): WalkPose {
  return {
    limb: new Float32Array(16), bobY: 0, shiftZ: 0, pitch: 0, roll: 0, twist: 0, secondary: 0, clearance: 0,
    phase: 0, amp: 0, contact: new Uint8Array(4),
  };
}

// Module-local bindings of the imported hot-path functions (see foot-plant.ts): a loader that reads an import through a
// getter would stop V8 inlining the call.
const bobFill = bobInto, breathFill = breathInto;
const wrapFill = (K: Float64Array): void => wrapSlot(K);

const TAU = Math.PI * 2;
/** A frame gap below this (s) is treated as no time passing, so the turn rate never divides by a near-zero gap. */
const MIN_DT_S = 1e-4;
/**
 * A rendered yaw step above this (rad) is a snap. The follower turns at most 14.97 degrees (0.261 rad) per frame
 * (smooth-motion.ts, Requirement 23.3), so only a snap passes 0.3 rad.
 */
export const YAW_SNAP_RAD = 0.3;
/** Without `turnYaw`, the rest of a turn is predicted as the yaw rate times this (s). */
const TURN_PREDICT_S = 0.1;
/** A change of the target facing above this (rad) in one frame means the turned frame is not settled. */
const TURN_JUMP_RAD = 0.05;
/** Smoothed turn rate (rad/s) at which the straight-path pitch scale and cap are fully lifted (task 15.9). */
export const TURN_FULL_RATE = 2;

/** Wraps `K[BK_WRAP]` to [-pi, pi] in place. Takes and returns no double (see the note above `bobFill`). */
function wrapSlot(K: Float64Array): void {
  const r = K[BK_WRAP]! % TAU;
  K[BK_WRAP] = r > Math.PI ? r - TAU : r < -Math.PI ? r + TAU : r;
}

/** Index of the actor in `GAIT_ACTORS`, used to offset the breathing. Linear scan over five names, no allocation. */
function actorIndex(p: GaitProfile): number {
  for (let k = 0; k < GAIT_ACTORS.length; k++) if (GAIT_ACTORS[k] === p.actor) return k;
  return 0;
}

/**
 * Advances `s` by one frame and writes the pose into `out`. The phase moves by ground distance only. A held screen
 * and the den freeze the phase; the eased channels then ease out over 0.25 s. A teleport adds no phase and bumps `epoch`.
 */
export function stepWalkPose(s: WalkState, p: GaitProfile, i: WalkInput, out: WalkPose, legs?: LegRig): void {
  const teleport = !s.seen || isTeleport(i.stepM);
  const den = i.form === "den";
  // A yaw jump above the heading limit is a snap (Reduce_Motion, a reset), not a turn: the body is placed, not turned,
  // so every foot re-plants in the new frame, as at a teleport (G.6: the walk uses the snapped positions).
  const K = s.body;
  K[BK_WRAP] = i.yaw - s.lastYaw;
  wrapFill(K);
  const yawStep = K[BK_WRAP]!;
  const snap = s.seen && !teleport && Math.abs(yawStep) > YAW_SNAP_RAD;
  if (teleport || snap) s.epoch++;
  else if (!i.held && !den) s.phase = advancePhase(s.phase, p, i.factor, i.stepM);

  const dtOk = i.dtSec >= MIN_DT_S && i.dtSec <= GAIT_MAX_DT_S;
  if (dtOk) {
    const target = !i.held && !den && i.speedMps > MOVING_MPS ? 1 : 0;
    s.blend = easeToward(s.blend, target, i.dtSec);
    s.liftGate = easeToward(s.liftGate, target, i.dtSec);
    if (teleport) s.turnRate = 0;
    else {
      const rate = yawStep / i.dtSec;
      s.turnRate += (rate - s.turnRate) * (1 - Math.exp(-i.dtSec / TURN_TAU_S));
    }
  } else if (teleport) s.turnRate = 0;
  s.lastYaw = i.yaw;
  s.seen = true;

  const rm = i.reduceMotion;
  const amp = easedAmp(s.blend, rm);
  const phase = s.phase;
  out.phase = phase;
  out.amp = amp;
  // Bob and breathing go through the state's Float64Array, so no double is passed or returned across a call (38.16).
  K[BK_PHASE] = phase; K[BK_AMP] = amp; K[BK_RM] = rm ? 1 : 0; K[BK_REST] = 1 - smoothstep01(s.blend);
  K[BK_TICK] = i.tick; K[BK_ACTOR] = actorIndex(p); K[BK_DEN] = den ? 1 : 0;
  bobFill(p, K);
  breathFill(p, K);
  out.bobY = K[BK_BOB]! + K[BK_BREATH]!;
  out.shiftZ = shiftOffset(p, phase, amp);
  out.twist = twistAngle(p, phase, amp);
  out.roll = rollAngle(p, s.turnRate, amp);
  // Task 15.9: per-actor pitch scale on straights; in a turn (smoothed turn rate, so it eases) the full 15.3 lean and
  // body drop come back, which the turning steps (turn-step.ts, tuned in 15.5) need for reach at a corner.
  const tw = s.turnRate > 0 ? s.turnRate / TURN_FULL_RATE : -s.turnRate / TURN_FULL_RATE;
  const turnW = tw > 1 ? 1 : tw;
  const ps0 = PITCH_SCALE[K[BK_ACTOR]!]!;
  out.pitch = chasePitch(i.speedMps, amp) * (ps0 + (1 - ps0) * turnW);
  out.secondary = secondaryAngle(p, phase, amp);
  const floor = MIN_CLEARANCE_FRAC * p.legLenM;
  const lifted = (p.lift * p.legLenM - floor) * s.liftGate;
  out.clearance = floor + (rm ? REDUCE_MOTION_SCALE * lifted : lifted);
  writeContacts(p, phase, out.contact);
  if (legs) {
    // Task 15.9: a long body pitched about its feet lifts its back hips by `-hipF sin(pitch)`, which the reach guard then
    // pays for by dropping the whole body (Woody crouched to 73 degree knees). Cap the pitch so that rise stays small.
    let sinLim = 1;
    for (let k = 0; k < p.contactLimbs; k++) {
      if (!legs.has[k] || !(legs.hipF[k]! < 0)) continue;
      const lim = (PITCH_RISE_FRAC * p.legLenM) / -legs.hipF[k]!;
      if (lim < sinLim) sinLim = lim;
    }
    sinLim = sinLim + (1 - sinLim) * turnW;
    if (-out.pitch > 0 && Math.sin(-out.pitch) > sinLim) out.pitch = -Math.asin(sinLim);
    const ps = s.plant;
    const D = ps.dead;
    if (!teleport && i.stepM > 0) {
      D[0] = D[0]! + i.stepM * Math.cos(i.yaw);
      D[1] = D[1]! - i.stepM * Math.sin(i.yaw);
    }
    const F = ps.frame;
    F[FR_X] = i.x ?? D[0]!; F[FR_Z] = i.z ?? D[1]!; F[FR_YAW] = i.yaw; F[FR_FACTOR] = i.factor;
    F[FR_BOB] = out.bobY; F[FR_SHIFT] = out.shiftZ; F[FR_PITCH] = out.pitch; F[FR_ROLL] = out.roll;
    F[FR_CLEAR] = out.clearance; F[FR_AMP] = out.amp; F[FR_PHASE] = phase;
    F[FR_DT] = dtOk ? i.dtSec : 0;
    F[FR_YAWRATE] = dtOk && !teleport && !snap ? yawStep / i.dtSec : 0;
    if (i.turnYaw === undefined) F[FR_TURN] = F[FR_YAWRATE]! * TURN_PREDICT_S;
    else { K[BK_WRAP] = i.turnYaw - i.yaw; wrapFill(K); F[FR_TURN] = K[BK_WRAP]!; }
    const ty = i.turnYaw === undefined ? i.yaw : i.turnYaw;
    K[BK_WRAP] = ty - s.lastTurnYaw;
    wrapFill(K);
    const jump = K[BK_WRAP]!;
    F[FR_STABLE] = jump < TURN_JUMP_RAD && jump > -TURN_JUMP_RAD ? 1 : 0;
    s.lastTurnYaw = ty;
    plantFeet(ps, p, legs, s.epoch, out.limb);
    out.bobY = out.bobY - ps.drop[0]!;
    if (i.factor > 0) {
      // A foot is down when it is planted: this includes a swing foot landed early and excludes a turning step.
      for (let k = 0; k < p.contactLimbs; k++) if (legs.has[k]) out.contact[k] = ps.mode[k] === MODE_STANCE ? 1 : 0;
    }
    writeHem(p, K, legs, out.limb);
  }
}
