/**
 * Hem and wrap swing (task 15.4, G.3, Requirement 38.10, 38.27). Pure and allocation-free.
 * Drac's two coat panels and Mummie's two wraps are one-bone limbs in slots 2 (left) and 3 (right). They are not
 * contacts, so they carry no Foot_Skate requirement. Each follows the leg on its side: a delayed copy of that leg's
 * hip swing, `secondaryPeak x cos(2 pi (u - SECONDARY_LAG))`, so it swings forward as the foot reaches forward, a
 * little late, and the two sides are half a cycle apart. For Drac the hip of a stepping leg peaks near 0.5 rad
 * (asin(beta S / 2 / L)), so the 0.20 rad peak is about 0.4 times it (the design says 0.5 times, a proposal).
 * Under Reduce_Motion `amp` already carries the 0.4 scale.
 */
import { BK_AMP, BK_PHASE, SECONDARY_LAG } from "./body-motion";
import type { GaitProfile } from "./gait-profile";
import type { LegRig } from "./leg-rig";

const TAU = Math.PI * 2;

/** Angle (rad, positive = lower part forward) of the panel or wrap that follows the leg with cycle position `u`. */
export function hemAngle(p: GaitProfile, u: number, amp: number): number {
  const c = Math.cos(TAU * (u - SECONDARY_LAG));
  return p.secondaryPeak * (p.secondaryOneSided ? (1 + c) / 2 : c) * amp;
}

/**
 * Writes the hip angle of limb slots 2 and 3 (`limb[8]` and `limb[12]`) for every non-contact limb that exists in
 * the Form. The other angles of those slots stay 0.
 */
export function writeHem(p: GaitProfile, K: Float64Array, legs: LegRig, limb: Float32Array): void {
  if (!(p.secondaryPeak > 0)) return;
  // The phase and the amplitude come in the scratch array `K` (BK_PHASE, BK_AMP) and the angle is written out inline,
  // so no double is passed or returned across a call (Requirement 38.16, see body-motion.ts).
  for (let k = p.contactLimbs; k < 4; k++) {
    if (!legs.has[k]) continue;
    const side = k - 2;
    const x = K[BK_PHASE]! + p.offsets[side]!;
    const c = Math.cos(TAU * (x - Math.floor(x) - SECONDARY_LAG));
    limb[4 * k] = p.secondaryPeak * (p.secondaryOneSided ? (1 + c) / 2 : c) * K[BK_AMP]!;
    limb[4 * k + 1] = 0; limb[4 * k + 2] = 0; limb[4 * k + 3] = 0;
  }
}
