/**
 * Distance-driven Gait_Phase, cadence, leg phases and contact windows (G.3, Requirement 38.2, 38.3, 38.4, 38.23).
 * Pure and allocation-free. The phase advances by ground distance over `S x factor`, never by time.
 */
import type { GaitProfile } from "./gait-profile";

/** A per-frame step above this (or a negative one) is a teleport and adds nothing. Equal to `MAX_STEP_M` in anim-rig.ts. */
export const GAIT_MAX_STEP_M = 20;
/** A frame gap above this (s) holds the eased state. Equal to `MAX_GAIT_DT_S` in anim-rig.ts. */
export const GAIT_MAX_DT_S = 0.25;

export function frac(x: number): number {
  return x - Math.floor(x);
}

/** True for the -1 marker, a step over `GAIT_MAX_STEP_M`, and anything not a finite non-negative number. */
export function isTeleport(stepM: number): boolean {
  return !(stepM >= 0 && stepM <= GAIT_MAX_STEP_M);
}

/** World length of one cycle: `S x factor`. */
export function worldStrideM(p: GaitProfile, factor: number): number {
  return p.strideM * factor;
}

/** Cycles per second at a ground speed: `speed / (S x factor)`. Stride times this is the speed. */
export function cadenceHz(p: GaitProfile, speedMps: number, factor: number): number {
  return factor > 0 ? speedMps / (p.strideM * factor) : 0;
}

/**
 * New phase after `stepM` metres of ground. A zero step, a teleport and a factor of 0 leave the phase unchanged.
 * The phase is not wrapped, so two frame rates covering the same path end at the same value.
 */
export function advancePhase(phase: number, p: GaitProfile, factor: number, stepM: number): number {
  if (isTeleport(stepM) || !(factor > 0) || stepM === 0) return phase;
  return phase + stepM / (p.strideM * factor);
}

/** Position of limb `k` in its own cycle, in [0, 1). */
export function limbU(p: GaitProfile, k: number, phase: number): number {
  return frac(phase + p.offsets[k]!);
}

/** A foot is in Foot_Contact for u < beta and in swing for u >= beta. */
export function inContact(u: number, beta: number): boolean {
  return u < beta;
}

/** Writes 1 into `out[k]` for each limb whose foot is in contact; limbs that are not contacts get 0. Four slots. */
export function writeContacts(p: GaitProfile, phase: number, out: Uint8Array): void {
  for (let k = 0; k < 4; k++) out[k] = k < p.contactLimbs && inContact(limbU(p, k, phase), p.beta) ? 1 : 0;
}

/** Number of contact limbs that are in swing at `phase`. */
export function swingCount(p: GaitProfile, phase: number): number {
  let n = 0;
  for (let k = 0; k < p.contactLimbs; k++) if (!inContact(limbU(p, k, phase), p.beta)) n++;
  return n;
}

/** Number of contact limbs whose foot is down at `phase`. */
export function contactCount(p: GaitProfile, phase: number): number {
  return p.contactLimbs - swingCount(p, phase);
}
