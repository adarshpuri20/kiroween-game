// Frozen monster heights and footprints (visual-pipeline-characters task 1.1). Captured from the part-list
// derivation before any character redesign; the anchors, the actor scale factor and the readability tests read
// these numbers, so a new model must fit them. Slots follow MONSTER_ORDER: wolfy, drac, mummie, franky.
// Changed after the freeze (Forest/Claude decision C1): Drac's active footprint is 9.0 m (was 4.78 m) so he reads
// at a similar width to the other Monsters; the height stays 24 m. Task 15.1 (visual-gothic-tracking): 10.5 m (was 9.0 m)
// for a larger cape flare under the 1.4x wider bell.
// Task 3.11 (characters-feel-world, Forest 2026-11-17): no frightened or den footprint is wider than its active
// form, and the active forms were slimmed so one common ACTOR_SIZE_FACTOR fits under the 28 m cap. Old to new:
// Wolfy active 8.855 to 8.6, frightened 13.836 to 7.5, den 12.453 to 8.4; Drac active 10.5 to 9.6;
// Mummie active 11.765 to 7.9, frightened 14.118 to 7.2, den 12.353 to 7.9; Franky active 11.098 to 9.5, frightened 11.098 to 8.6, den 11.098 to 9.1.
// Woody (not in this table): footprint 10.189 to 7.67 (characters/woody.ts).
// Units: metres at model scale 1 (footprint = across-the-street width).

import { ACTOR_SIZE_FACTOR } from "./readability";

export type FootprintForm = "active" | "frightened" | "den";

/**
 * Model height in metres per slot (active form).
 * Task 3.23 second pass (Forest 2026-11-17 19:20, orchestrator amendment): heights are unfrozen so each monster has its
 * own height. Old to new: Wolfy 22 to 18, Drac 24 to 30, Mummie 20 to 25, Franky 24 to 20. (Wolfy was set to 17.5 first;
 * perspective makes the on-screen height a little under proportional, and 17.5 m came out at 31.86 px at 1536x864, below
 * the 32 px gate-C floor, so it is 18 m, still the lowest.) Footprints: only Mummie
 * active changed, 7.9 to 8.4 m (the longer trailing wraps set the front-to-back depth); every other footprint is as
 * pinned (Franky stays 9.5 m: a wider brute would hit the 28 m cap). Wolfy frightened is now 13.5 m tall (was 16.5 m,
 * about 0.75 of the active height); Wolfy's footprints are unchanged because only x and y are squashed.
 * The actor scale now comes from one reference height (ACTOR_REFERENCE_HEIGHT_M in readability.ts), so these heights
 * show on screen in proportion.
 */
export const HEIGHTS_M: readonly number[] = Object.freeze([18, 30, 25, 20]);

/** Model height in metres at the 3.11 size: the model-scale height times ACTOR_SIZE_FACTOR (relative to gate C). */
export function scaledHeightM(slot: number): number {
  return (HEIGHTS_M[slot] ?? HEIGHTS_M[0]!) * ACTOR_SIZE_FACTOR;
}

/** Footprint in metres at the 3.11 size: the model-scale footprint times ACTOR_SIZE_FACTOR (relative to gate C). */
export function scaledFootprintM(slot: number, form: FootprintForm): number {
  return (FOOTPRINT_M[slot] ?? FOOTPRINT_M[0]!)[form] * ACTOR_SIZE_FACTOR;
}

/** Footprint in metres per slot and form. */
export const FOOTPRINT_M: readonly Readonly<Record<FootprintForm, number>>[] = Object.freeze([
  Object.freeze({ active: 8.6, frightened: 7.5, den: 8.4 }),
  Object.freeze({ active: 9.6, frightened: 5.354581673306773, den: 6.119521912350598 }),
  Object.freeze({ active: 8.4, frightened: 7.2, den: 7.9 }),
  Object.freeze({ active: 9.5, frightened: 8.6, den: 9.1 }),
]);
