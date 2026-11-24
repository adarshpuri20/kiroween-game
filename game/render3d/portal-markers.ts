// Portal glow: one steady, faint disc on the ground at each wrap-portal end (characters-feel-world task 8.15, R4).
// The glows are instances of the merged groundDiscs mesh (no draw call added), placed after the lamp pools and
// before the actor discs, so pickups and actors draw over them. aPool.x = -2 marks a steady-alpha instance
// (see patchPoolShader); aPool.y is the alpha. The painted pad itself is street detail (city/street-detail.ts).
import { placeInstance, type GroundDiscs } from "./ground-discs";
import { PORTAL_GLOW_ALPHA } from "../render/wrap-model";
import type { Vec3 } from "./world";

/**
 * Glow radius (m). Was 10; halved in maze-dual-carriageway-and-wraps task 6.1 (criterion 2.17) so the disc's area,
 * and its spill into a nearby monster's FC5 ring, falls by 75%. The pad (7 m arms) still frames it.
 */
export const PORTAL_GLOW_RADIUS_M = 5;
/** Steady glow alpha (defined in portal-fx.ts with the flash maths). The clarity checklist limit is 0.35. */
export { PORTAL_GLOW_ALPHA };
/** Painterly-neon cyan rim light; the violet-white pad (city/palette.ts PORTAL_PAD) sits on it. */
export const PORTAL_GLOW_COLOUR = "#52d9ff";

/** Writes one glow per portal end into instances `discs.lamps` to `discs.base - 1`. */
export function createPortalGlows(discs: GroundDiscs, ends: readonly Vec3[]): void {
  const n = Math.min(ends.length, discs.portals);
  for (let i = 0; i < n; i++) {
    const e = ends[i] as Vec3;
    const index = discs.lamps + i;
    placeInstance(discs, index, e.x, e.z, PORTAL_GLOW_RADIUS_M * 2, PORTAL_GLOW_COLOUR);
    discs.pool.setXY(index, -2, PORTAL_GLOW_ALPHA);
  }
  discs.pool.needsUpdate = true;
}
