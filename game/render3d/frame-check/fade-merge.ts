// Pure helper for the see-through fade in the ID frame (visual-gothic-tracking task 10.1, Requirement 10.7).
// Development-only: imported by the frame-check hook and tests.

import { CLASS_ID } from "./classes";

const BUILDING_IDS: ReadonlySet<number> = new Set([CLASS_ID.wall, CLASS_ID.window, CLASS_ID.roof]);

/**
 * Pixels that are `sky` in the apply frame (dither discards on) and a building class in the solid frame
 * (fade forced off) take the building class; every other pixel keeps its apply-frame class.
 */
export function mergeFadeIds(apply: ArrayLike<number>, solid: ArrayLike<number>): Uint8Array {
  const out = new Uint8Array(apply.length);
  for (let i = 0; i < out.length; i++) {
    const a = apply[i]!;
    const s = solid[i] ?? 0;
    out[i] = a === CLASS_ID.sky && BUILDING_IDS.has(s) ? s : a;
  }
  return out;
}
