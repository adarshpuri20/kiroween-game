// Tracking_Spotlight drawing (Spec C, Requirement 8, task 9.2): writes one pool instance per Actor into the
// ground-disc mesh each frame. No extra draw call, no light object, no allocation. Reads only; the model is
// spotlight-model.ts and is pure.
import type { WolfyForm } from "./actors";
import { distanceToSegment } from "./city/ring";
import type { Point, Ring } from "./city/ring";
import { writeDisc, writePool, type GroundDiscs } from "./ground-discs";
import { DISC_MAX_M, discDiameter, discPulse } from "./readability";
import { spotlightFor, type SpotlightActor } from "./spotlight-model";

const PT: [number, number] = [0, 0];

/** Distance in metres from (x, z) to the slab edge: to the outline when there is one, else to the box. */
export function makeSlabDistance(
  outline: Ring, box: { minX: number; maxX: number; minZ: number; maxZ: number },
): (x: number, z: number) => number {
  if (outline.length < 2) {
    return (x, z) => Math.max(0, Math.min(x - box.minX, box.maxX - x, z - box.minZ, box.maxZ - z));
  }
  return (x, z) => {
    PT[0] = x;
    PT[1] = z;
    let best = Infinity;
    for (let i = 0; i < outline.length; i++) {
      best = Math.min(best, distanceToSegment(PT as Point, outline[i] as Point, outline[(i + 1) % outline.length] as Point));
    }
    return best;
  };
}

const SLOT: Readonly<Record<SpotlightActor, number>> = { woody: 0, wolfy: 1, drac: 2, mummie: 3, franky: 4 };

/** Writes the pool under `actor` (slot = its disc index). */
export function writeSpotlight(
  discs: GroundDiscs, actor: SpotlightActor, form: WolfyForm, x: number, z: number, discDiameter: number,
  tick: number, reduceMotion: boolean, slabDistance: (x: number, z: number) => number,
): void {
  const s = spotlightFor(
    { actor, form, den: form === "den", x, z, discDiameter, tick, reduceMotion }, slabDistance,
  );
  writePool(discs, SLOT[actor], x, z, s.diameter, discDiameter, s.colour, s.intensity);
}

/** Writes the disc and the pool of one Actor at `at` (Scene_Space); the pool follows the drawn disc size. */
export function writeActorDisc(
  h: { discs: GroundDiscs; slabDistance: (x: number, z: number) => number },
  actor: SpotlightActor, form: WolfyForm, at: { x: number; z: number }, footprintM: number, factor: number,
  colour: string, tick: number, reduceMotion: boolean, scale = 1,
): void {
  const d = Math.min(discDiameter(footprintM, factor) * discPulse(tick, reduceMotion), DISC_MAX_M) * scale;
  writeDisc(h.discs, SLOT[actor], at.x, at.z, d, colour);
  writeSpotlight(h.discs, actor, form, at.x, at.z, d, tick, reduceMotion, h.slabDistance);
}

/** Hides the pool of `actor` (the monster is not in the round). */
export function hideSpotlight(discs: GroundDiscs, actor: SpotlightActor): void {
  writePool(discs, SLOT[actor], 0, 0, 0, 0, "#ffffff", 0);
}
