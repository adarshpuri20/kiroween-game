/**
 * Gait_Profile table (characters-feel-world G.5, Requirement 38.8). Pure data, no Three.js.
 * Every number marked "proposal" is a default that Forest can override at the G gate (38.26).
 *
 * Lengths are model units (the world length is the model length times the actor factor).
 * `strideM` is S, the ground covered by one full leg cycle at factor 1. Cadence is never stored: it is
 * speed / (S x factor), so stride x cadence equals ground speed by construction (38.4).
 * Limb slots: 0..3. Woody uses four contact limbs [front-left, front-right, back-left, back-right]; the bipeds
 * use slots 0 (left) and 1 (right). Slots 2 and 3 of the bipeds are not contacts (Drac's coat panels).
 */
import type { ActorKind } from "../pose";

export type GaitActor = ActorKind;
export type GaitRowKey = "walk" | "frightened";

export const GAIT_ACTORS: readonly GaitActor[] = ["woody", "wolfy", "drac", "mummie", "franky"];

/** Vault reach factor: the hip never needs a leg longer than sigma x L (G.3). */
export const SIGMA = 0.97;
/**
 * Chase pitch multiplier per actor on a straight, index = GAIT_ACTORS order (task 15.9, proposals for Forest). The
 * chase lean was 15 degrees at speed for all five (CHASE_LEAN_MAX 0.26 rad); Wolfy is already a hunched wedge, Mummie a
 * stiff column and Drac a tall spike, so they lean less. In a turn the full lean returns (walk-pose.ts TURN_FULL_RATE).
 */
export const PITCH_SCALE: Float64Array = Float64Array.from([1, 0.4, 0.5, 0.4, 0.6]);
/**
 * Largest hip rise (fraction of the leg length) the chase pitch may cause on a straight (task 15.9). The pitch turns the
 * body about the ground-level origin, so Woody's back hips (3.6 m behind it) rose 0.7 m at 15 degrees and the reach
 * guard dropped the whole body to 0.76 of its hip height (knees 73 degrees at mid-stance: the crouch in the capture).
 */
export const PITCH_RISE_FRAC = 0.01;
/** Frightened stride is the normal stride over this, so the cadence is this times higher (38.18, proposal). */
export const FRIGHTENED_STRIDE_DIVISOR = 1.3;
/** Calmer walk under Reduce_Motion: eased channels times this (38.11). */
export const REDUCE_MOTION_SCALE = 0.4;
/** Easing time of the eased channels, the lift gate and the death-beat stop (38.6, 38.19, proposal). */
export const EASE_S = 0.25;
/** Idle and den breathing: amplitude as a fraction of the Form height; the cap is 0.01 (38.17, proposal). */
export const BREATH_FRAC = 0.004;
export const BREATH_MAX_FRAC = 0.01;
/** Smoothed render speed (m/s) above which an actor counts as moving. */
export const MOVING_MPS = 1;
/** Floor swing clearance as a fraction of the leg length (G.3, proposal). */
export const MIN_CLEARANCE_FRAC = 0.03;
/** Speed assumed for the reference cadence in the table (G.5 shows it at factor 2). */
export const REF_FACTOR = 2;

export type Offsets = readonly [number, number, number, number];

export type GaitProfile = {
  readonly actor: GaitActor;
  readonly row: GaitRowKey;
  /** S in model units. */
  readonly strideM: number;
  /** Duty factor: a foot is in contact for u < beta. At least 0.5 for every row. */
  readonly beta: number;
  /** Hip height of the Form: the leg length L. */
  readonly legLenM: number;
  readonly heightM: number;
  readonly denHeightM: number;
  /** Number of contact limbs counted from slot 0: 4 for Woody, 2 for the others. */
  readonly contactLimbs: 2 | 4;
  /** Phase offset per limb slot. */
  readonly offsets: Offsets;
  /** Bounce as a fraction of L. */
  readonly bounce: number;
  /** 0 for a symmetric bounce; above 0 the drop towards touchdown is faster (Franky's stomp). */
  readonly dropSkew: number;
  /** Side shift as a fraction of S (at most 0.015). */
  readonly shift: number;
  readonly twistRad: number;
  /** Swing clearance as a fraction of L. */
  readonly lift: number;
  readonly rollMax: number;
  /** Peak of the hem or wrap lag (rad), 0 for actors that have none. */
  readonly secondaryPeak: number;
  /**
   * True when the hem or wrap swings only forward of its rest pose, between 0 and `secondaryPeak` (Mummie's wraps: the
   * rest pose already trails back, and a swing further back would widen the footprint past the table value).
   */
  readonly secondaryOneSided: boolean;
  /** Ground speed (m/s) the table is quoted at (config.ts: Woody 50, 0.9 for monsters, Mummie 0.8 of that, frightened 25). */
  readonly refSpeedMps: number;
};

const BIPED: Offsets = [0, 0.5, 0, 0];
/** Diagonal trot: front-left and back-right at 0, front-right and back-left at 0.5 (38.23). */
const TROT: Offsets = [0, 0.5, 0.5, 0];

type Walk = Omit<GaitProfile, "row">;

const WALK: Readonly<Record<GaitActor, Walk>> = {
  woody: {
    actor: "woody", strideM: 9, beta: 0.55, legLenM: 6.8, heightM: 20, denHeightM: 20, contactLimbs: 4, offsets: TROT,
    bounce: 0.05, dropSkew: 0, shift: 0.012, twistRad: 0.1, lift: 0.14, rollMax: 0.1, secondaryPeak: 0, secondaryOneSided: false, refSpeedMps: 50,
  },
  wolfy: {
    actor: "wolfy", strideM: 14, beta: 0.5, legLenM: 6.5, heightM: 18, denHeightM: 8, contactLimbs: 2, offsets: BIPED,
    bounce: 0.04, dropSkew: 0, shift: 0.012, twistRad: 0.12, lift: 0.16, rollMax: 0.14, secondaryPeak: 0, secondaryOneSided: false, refSpeedMps: 45,
  },
  drac: {
    actor: "drac", strideM: 8, beta: 0.5, legLenM: 6, heightM: 30, denHeightM: 5, contactLimbs: 2, offsets: BIPED,
    bounce: 0.115, dropSkew: 0, shift: 0.008, twistRad: 0.05, lift: 0.25, rollMax: 0.06, secondaryPeak: 0.2, secondaryOneSided: false, refSpeedMps: 45,
  },
  mummie: {
    actor: "mummie", strideM: 7, beta: 0.5, legLenM: 8.5, heightM: 25, denHeightM: 4.7, contactLimbs: 2, offsets: BIPED,
    bounce: 0.095, dropSkew: 0, shift: 0.012, twistRad: 0.14, lift: 0.04, rollMax: 0.04, secondaryPeak: 0.15, secondaryOneSided: true, refSpeedMps: 36,
  },
  franky: {
    actor: "franky", strideM: 10, beta: 0.58, legLenM: 7.2, heightM: 20, denHeightM: 4.7, contactLimbs: 2, offsets: BIPED,
    bounce: 0.06, dropSkew: 0.4, shift: 0.012, twistRad: 0.12, lift: 0.1, rollMax: 0.05, secondaryPeak: 0, secondaryOneSided: false, refSpeedMps: 45,
  },
};

/** Frightened Form: own leg length and height from the Form's part list (proposals where the list has stub legs). */
const FRIGHT: Readonly<Record<GaitActor, { legLenM: number; heightM: number }>> = {
  woody: { legLenM: 6.8, heightM: 20 },
  wolfy: { legLenM: 3.5, heightM: 13.5 },
  // Task 15.4: 2.6 (was 2.0). The frightened half-stride is S / 1.3 x beta / 2 = 1.54 m; over a 2.0 m leg (ratio 0.77)
  // a swing foot at touchdown is out of reach of the stance-led vault (Mummie 0.52, Franky 0.62 hold). 2.6 gives 0.59.
  drac: { legLenM: 2.6, heightM: 21 },
  mummie: { legLenM: 2.6, heightM: 15 },
  franky: { legLenM: 3.6, heightM: 18 },
};
const FRIGHTENED_LIFT_SCALE = 0.6;
const FRIGHTENED_SPEED_MPS = 25;

function build(actor: GaitActor): { walk: GaitProfile; frightened: GaitProfile } {
  const w = WALK[actor];
  const walk: GaitProfile = { ...w, row: "walk" };
  // Woody is never frightened, so his frightened row is the walk row.
  if (actor === "woody") return { walk, frightened: walk };
  const f = FRIGHT[actor];
  const frightened: GaitProfile = {
    ...w, row: "frightened", strideM: w.strideM / FRIGHTENED_STRIDE_DIVISOR, legLenM: f.legLenM, heightM: f.heightM,
    lift: w.lift * FRIGHTENED_LIFT_SCALE, refSpeedMps: FRIGHTENED_SPEED_MPS,
  };
  return { walk, frightened };
}

const TABLE: Readonly<Record<GaitActor, { walk: GaitProfile; frightened: GaitProfile }>> = {
  woody: build("woody"), wolfy: build("wolfy"), drac: build("drac"), mummie: build("mummie"), franky: build("franky"),
};

/** The row for an actor and Form. Frightened and flashing Forms use the frightened row; active and den use the walk row. */
export function gaitProfile(actor: GaitActor, form: "active" | "frightened" | "frightenedFlash" | "den"): GaitProfile {
  const row = TABLE[actor];
  return form === "frightened" || form === "frightenedFlash" ? row.frightened : row.walk;
}

/** Reference cadence (cycles per second) of a row at its reference speed and `REF_FACTOR` (the G.5 column). */
export function referenceCadenceHz(p: GaitProfile): number {
  return p.refSpeedMps / (p.strideM * REF_FACTOR);
}
