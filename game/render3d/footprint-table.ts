// Frozen monster heights and footprints (visual-pipeline-characters task 1.1). Captured from the part-list
// derivation before any character redesign; the anchors, the actor scale factor and the readability tests read
// these numbers, so a new model must fit them. Slots follow MONSTER_ORDER: wolfy, drac, mummie, franky.
// Changed after the freeze (Forest/Claude decision C1): Drac's active footprint is 9.0 m (was 4.78 m) so he reads
// at a similar width to the other Monsters; the height stays 24 m. Task 15.1 (visual-gothic-tracking): 10.5 m (was 9.0 m)
// for a larger cape flare under the 1.4x wider bell.
// Units: metres at model scale 1 (footprint = across-the-street width).

export type FootprintForm = "active" | "frightened" | "den";

/** Model height in metres per slot. */
export const HEIGHTS_M: readonly number[] = Object.freeze([22, 24, 20, 24]);

/** Footprint in metres per slot and form. */
export const FOOTPRINT_M: readonly Readonly<Record<FootprintForm, number>>[] = Object.freeze([
  Object.freeze({ active: 8.855345911949687, frightened: 13.836477987421386, den: 12.452830188679247 }),
  Object.freeze({ active: 10.5, frightened: 5.354581673306773, den: 6.119521912350598 }),
  Object.freeze({ active: 11.764705882352942, frightened: 14.11764705882353, den: 12.352941176470589 }),
  Object.freeze({ active: 11.098265895953757, frightened: 11.098265895953757, den: 11.098265895953757 }),
]);
