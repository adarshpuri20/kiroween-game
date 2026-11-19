/**
 * State of the foot planting (task 15.3, extended in 15.5): the `PlantState` typed arrays, the slot indices of the
 * per-frame inputs, and the two frame conversions of a foot anchor. Pure, no Three.js. Typed arrays on purpose: see
 * the note in foot-plant.ts about boxed doubles.
 */

/** Slots of `PlantState.frame`, written by the walk before `plantFeet`. */
export const FR_X = 0, FR_Z = 1, FR_YAW = 2, FR_FACTOR = 3, FR_BOB = 4, FR_SHIFT = 5, FR_PITCH = 6, FR_ROLL = 7,
  FR_CLEAR = 8, FR_AMP = 9, FR_PHASE = 10, FR_YAWRATE = 11, FR_DT = 12, FR_TURN = 13, FR_STABLE = 14;
/** Slots of `PlantState.trig`: sin and cos of pitch and roll, yaw. */
export const T_SP = 0, T_CP = 1, T_SR = 2, T_CR = 3, T_SY = 4, T_CY = 5;

/** Per-limb modes: 0 needs init, 1 stance (planted), 2 swing, 3 turning step (a short early step, 15.5). */
export const MODE_INIT = 0, MODE_STANCE = 1, MODE_SWING = 2, MODE_TURN = 3;

export type PlantState = {
  /** The `WalkState.epoch` last handled; a different value re-anchors every limb. */
  epoch: number;
  /** Per limb: see `MODE_*`. */
  mode: Uint8Array;
  anchorX: Float64Array; anchorZ: Float64Array;
  startX: Float64Array; startZ: Float64Array;
  /** Per limb: foot height above the ground when a turning step began. */
  startY: Float64Array;
  /**
   * Root x, z, yaw, factor, bobY, shiftZ, pitch, roll, clearance, amp, phase, yaw rate, frame gap, the yaw still to
   * turn, and 1 when the target facing did not jump this frame (see `FR_*`).
   */
  frame: Float64Array;
  trig: Float64Array;
  /** Number of limbs whose reach clamped on the last call. */
  clamped: number;
  /** Dead-reckoned scene position, used when the caller gives no position. */
  dead: Float64Array;
  /** IK input and output slots. */
  io: Float64Array;
  /** Per-limb scratch row of `stepLimb`. */
  row: Float64Array;
  /** Per limb: body-frame target (x, y, z) and swing parameter. */
  target: Float64Array;
  /** [0] total body drop (model units) below the walk's bobY on the last call; [1] the hip-rise part. */
  drop: Float64Array;
  /** Per limb: shortest hip-to-foot distance of the current stance, and of the last completed one (swing tuck). */
  stanceMin: Float64Array;
  stancePrev: Float64Array;
  /** Per limb: 1 = landed early by a turning step and kept planted until its phase says stance (15.5). */
  hold: Uint8Array;
  /** Per limb: progress of the turning step in [0, 1], and its rate (1 / duration in s). */
  tau: Float64Array;
  rate: Float64Array;
  /** Number of turning steps started since the state was created (tests and the report read it). */
  turnSteps: number;
  /** Per limb (Woody): 1 = ready to re-plant (2 = and its phase says stance), waiting for its diagonal partner. */
  ready: Uint8Array;
  /** Range-test inputs of turn-step.ts: [0] yaw look-ahead, [1] tan of the abduction limit, [2] reach fraction. */
  range: Float64Array;
  /** 1 when a stance foot wanted a turning step last frame but the contact rule held it down. */
  needStep: number;
  /** Per limb (Woody): absolute yaw of the re-plant frame, fixed when the turning step begins (15.5). */
  stageYaw: Float64Array;
  /** 1 when a phase lift-off was held back this frame because another foot is in a turning step (15.5). */
  blocked: number;
};

export function createPlantState(): PlantState {
  return {
    epoch: -1, mode: new Uint8Array(4), anchorX: new Float64Array(4), anchorZ: new Float64Array(4),
    startX: new Float64Array(4), startZ: new Float64Array(4), startY: new Float64Array(4), frame: new Float64Array(15),
    trig: new Float64Array(6),
    clamped: 0, dead: new Float64Array(2), io: new Float64Array(8), row: new Float64Array(4), target: new Float64Array(16), drop: new Float64Array(2),
    stanceMin: new Float64Array(4).fill(Infinity), stancePrev: new Float64Array(4).fill(Infinity),
    hold: new Uint8Array(4), tau: new Float64Array(4), rate: new Float64Array(4), ready: new Uint8Array(4), range: new Float64Array(3), turnSteps: 0,
    needStep: 0, stageYaw: new Float64Array(4), blocked: 0,
  };
}

/** Anchors limb `k` at its body-frame point `target[4k]`, `target[4k + 2]`. */
export function setAnchor(ps: PlantState, k: number): void {
  const F = ps.frame, G = ps.trig, T = ps.target;
  const bx = T[4 * k]!, bz = T[4 * k + 2]!;
  ps.anchorX[k] = F[FR_X]! + (bx * G[T_CY]! + bz * G[T_SY]!) * F[FR_FACTOR]!;
  ps.anchorZ[k] = F[FR_Z]! + (-bx * G[T_SY]! + bz * G[T_CY]!) * F[FR_FACTOR]!;
}

/** Writes the body-frame (x, z) of the anchor of limb `k` into `target[4k]`, `target[4k + 2]`. */
export function anchorInBody(ps: PlantState, k: number): void {
  const F = ps.frame, G = ps.trig, T = ps.target;
  const dx = (ps.anchorX[k]! - F[FR_X]!) / F[FR_FACTOR]!;
  const dz = (ps.anchorZ[k]! - F[FR_Z]!) / F[FR_FACTOR]!;
  T[4 * k] = dx * G[T_CY]! - dz * G[T_SY]!;
  T[4 * k + 2] = dx * G[T_SY]! + dz * G[T_CY]!;
}
