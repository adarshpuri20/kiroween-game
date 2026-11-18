// Pure model of the Tracking_Spotlight pool under each Actor (Spec C, Requirement 8). No Three.js, no
// randomness. The drawing code (task 9.2) reads SpotlightOut; nothing here touches simulation state.
import type { WolfyForm } from "./actors";
import {
  discPulse, DRAC_DISC_COLOUR, FRANKY_DISC_COLOUR, FRIGHTENED_DISC_COLOUR, MUMMIE_DISC_COLOUR, WOLFY_DISC_COLOUR,
  WOODY_DISC_COLOUR,
} from "./readability";

export type SpotlightActor = "woody" | "wolfy" | "drac" | "mummie" | "franky";

export const POOL_SCALE = 1.8; // pool diameter = disc diameter x 1.8 (was 1.35)
export const POOL_RING_MIN_M = 5; // the pool shows at least this much ring outside the disc (Property 18)
/** Intensity gain for monster pools only (Woody's pool is unchanged). Alpha stays <= 0.75 * 1.3 < 1. */
export const MONSTER_POOL_GAIN = 1.3;
export const DEN_DIM = 0.4; // intensity multiplier in the den form
export const POOL_EDGE_CLEARANCE_M = 5; // the circle stays at least this far inside the slab edge

export type SpotlightInput = {
  actor: SpotlightActor;
  form: WolfyForm;
  den: boolean;
  x: number;
  z: number;
  discDiameter: number;
  tick: number;
  reduceMotion: boolean;
};

export type SpotlightOut = { colour: string; intensity: number; diameter: number };

const SIGNATURE: Readonly<Record<SpotlightActor, string>> = {
  woody: WOODY_DISC_COLOUR,
  wolfy: WOLFY_DISC_COLOUR,
  drac: DRAC_DISC_COLOUR,
  mummie: MUMMIE_DISC_COLOUR,
  franky: FRANKY_DISC_COLOUR,
};

/** Signature colour, or frightened cyan for a frightened monster (Woody is never frightened). */
export function spotlightColour(actor: SpotlightActor, form: WolfyForm): string {
  if (actor !== "woody" && (form === "frightened" || form === "frightenedFlash")) return FRIGHTENED_DISC_COLOUR;
  return SIGNATURE[actor];
}

/**
 * Spotlight for one Actor. `slabDistance(x, z)` is the distance in metres from the point to the slab edge.
 * The diameter never exceeds twice (that distance minus the clearance), so the pool stays on the slab.
 */
export function spotlightFor(
  i: SpotlightInput, slabDistance: (x: number, z: number) => number,
): SpotlightOut {
  const dim = (i.den ? DEN_DIM : 1) * (i.actor === "woody" ? 1 : MONSTER_POOL_GAIN);
  const maxRadius = Math.max(0, slabDistance(i.x, i.z) - POOL_EDGE_CLEARANCE_M);
  return {
    colour: spotlightColour(i.actor, i.form),
    intensity: dim * discPulse(i.tick, i.reduceMotion),
    diameter: Math.min(Math.max(POOL_SCALE * i.discDiameter, i.discDiameter + 2 * POOL_RING_MIN_M), 2 * maxRadius),
  };
}
