/**
 * Upper bound of how far a roof plan rises above the wall top (visual-gothic-tracking task 6.2).
 * Used as the per-building roof rise of the occluder test, so a sight line that passes below a spire or turret
 * still counts the building as an occluder. Pure: no Three.js.
 */
import { COPING_H_M, GABLE_RISE_MAX_M, HIP_RISE_MAX_M, MERLON_H_M } from "./roof-gothic";
import type { RoofPlan } from "./roof-style";
import { TOWER_MAX_RISE_M, TURRET_CAP_HEIGHT_M, TURRET_HEIGHT_M } from "./roof-towers";

const BASE_RISE: Readonly<Record<RoofPlan["base"], number>> = {
  parapet: COPING_H_M + MERLON_H_M,
  gable: GABLE_RISE_MAX_M,
  hip: HIP_RISE_MAX_M,
};

/** Highest point of the roof of `plan` above the wall top (m). */
export function roofRise(plan: RoofPlan): number {
  let rise = BASE_RISE[plan.base];
  if (plan.turrets > 0) rise = Math.max(rise, TURRET_HEIGHT_M + TURRET_CAP_HEIGHT_M);
  if (plan.tower) rise = Math.max(rise, TOWER_MAX_RISE_M);
  return rise;
}
