/**
 * Leg geometry read from a Form's part list (G.3: "read from the part list, not hard-coded"). Pure, no Three.js.
 * Built once per Form at scene build; the walk reads it every frame without allocating.
 *
 * Frame: model coordinates as authored, pivots as (forward, up). `latSign` turns the model lateral coordinate into
 * the heading-frame lateral (`z`): +1 for parts authored facing +x, -1 for parts authored facing +z (the Form group is
 * turned by +90 degrees, see `MONSTER_FRONT_YAW`).
 */
import type { CharPart } from "../parts";
import { dirAngle } from "./limb-ik";

/**
 * Typed arrays on purpose: a plain number array has an element kind (small integers or doubles) that differs per
 * actor, and a polymorphic load from a double array boxes the number on the heap every frame.
 */
export type LegRig = {
  latSign: 1 | -1;
  /** 1 for each limb slot that has a leg in this Form. */
  has: Uint8Array;
  hipF: Float64Array; hipU: Float64Array; hipLat: Float64Array;
  kneeF: Float64Array; kneeU: Float64Array;
  ankleF: Float64Array; ankleU: Float64Array;
  /** Contact point (toe when the limb has a foot link, else the ankle) at rest. */
  contactF: Float64Array; contactU: Float64Array;
  /** Thigh, shin and foot-link lengths (`foot` is 0 when there is no foot link). */
  thighLen: Float64Array; shinLen: Float64Array; footLen: Float64Array;
  /** Rest angles of the thigh, shin and foot (from straight down, positive forward). */
  thighRest: Float64Array; shinRest: Float64Array; footRest: Float64Array;
};

const zeros = (): Float64Array => new Float64Array(4);

export function emptyLegRig(latSign: 1 | -1 = 1): LegRig {
  return {
    latSign, has: new Uint8Array(4), hipF: zeros(), hipU: zeros(), hipLat: zeros(), kneeF: zeros(), kneeU: zeros(),
    ankleF: zeros(), ankleU: zeros(), contactF: zeros(), contactU: zeros(), thighLen: zeros(), shinLen: zeros(),
    footLen: zeros(), thighRest: zeros(), shinRest: zeros(), footRest: zeros(),
  };
}

/** Builds the leg rig of a part list. A Form without limb parts gives a rig with no legs. */
export function buildLegRig(parts: readonly CharPart[], fwdZ: boolean): LegRig {
  const r = emptyLegRig(fwdZ ? -1 : 1);
  for (const part of parts) {
    const limb = part.rig?.limb;
    if (!limb || !part.rig) continue;
    const k = limb.slot;
    const [hf, hu] = part.rig.pivot;
    if (!r.has[k]) {
      r.has[k] = 1;
      r.hipF[k] = hf; r.hipU[k] = hu; r.hipLat[k] = limb.lat;
      r.kneeF[k] = limb.knee[0]; r.kneeU[k] = limb.knee[1];
      r.ankleF[k] = limb.ankle[0]; r.ankleU[k] = limb.ankle[1];
      r.contactF[k] = limb.ankle[0]; r.contactU[k] = limb.ankle[1];
    }
    if (limb.segment === 2 && !fwdZ) {
      // Foot link of a digitigrade leg: a lathe from the hock along (-sin rz, cos rz) for `size[1]`.
      const rz = part.rot?.[2] ?? 0;
      const len = part.size[1];
      r.footLen[k] = len;
      r.contactF[k] = part.pos[0] - len * Math.sin(rz);
      r.contactU[k] = part.pos[1] + len * Math.cos(rz);
    }
  }
  for (let k = 0; k < 4; k++) {
    if (!r.has[k]) continue;
    r.thighLen[k] = Math.hypot(r.kneeF[k]! - r.hipF[k]!, r.kneeU[k]! - r.hipU[k]!);
    r.shinLen[k] = Math.hypot(r.ankleF[k]! - r.kneeF[k]!, r.ankleU[k]! - r.kneeU[k]!);
    r.thighRest[k] = dirAngle(r.kneeF[k]! - r.hipF[k]!, r.kneeU[k]! - r.hipU[k]!);
    r.shinRest[k] = dirAngle(r.ankleF[k]! - r.kneeF[k]!, r.ankleU[k]! - r.kneeU[k]!);
    if (r.footLen[k]! > 0) r.footRest[k] = dirAngle(r.contactF[k]! - r.ankleF[k]!, r.contactU[k]! - r.ankleU[k]!);
  }
  return r;
}
