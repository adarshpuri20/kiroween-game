// IP review (Q2, Forest to confirm): Franky's patchwork seams and the electric-blue chest spark are generic
// stitched-together-creature cues, and a blue spark is not a studio design. The head is rounded with an off-centre
// seam, not a flat-topped box. There are no neck electrodes, the skin is slate and never green, and the face is not
// the classic film make-up. Checked by tests/ip-monsters.test.ts.
// Franky: lumbering patchwork creature. Original design built from primitives, no external asset.
// IP note: mismatched limb blocks, stitch seams and a rounded head with an off-centre seam. No green skin,
// no neck bolts, no flat-top head. Pure descriptions in Scene_Space metres, model faces +x, origin on the ground.
// Material use: body = torso and big limbs (muted slate, tinted when frightened), bodyDark = small limbs and seams,
// glowEye = lime eyes, spark = the electric-blue chest spark (10.6 maps it to a bright blue basic material and dims it
// when frightened by leaving it out of the tinted set).
import type { MonsterPartSet, Part } from "./monster-parts";

/** Active Franky: unequal arms and legs, seam strips, rounded head, chest spark. */
export const FRANKY_ACTIVE_PARTS: readonly Part[] = [
  { name: "legLong", shape: "box", material: "body", pos: [0, 3.4, 2.2], size: [3.4, 6.8, 3.2] },
  { name: "legShort", shape: "box", material: "bodyDark", pos: [0, 2.2, -2.4], size: [3.8, 4.4, 3.6] },
  { name: "torso", shape: "box", material: "body", pos: [0, 9.4, 0], size: [6.4, 6.4, 8] },
  { name: "armBig", shape: "box", material: "bodyDark", pos: [0.6, 8.2, 5.6], size: [3.6, 7.4, 3.4] },
  { name: "armSmall", shape: "box", material: "body", pos: [0, 9.6, -5.2], size: [2.4, 4.6, 2.4] },
  { name: "seamBelt", shape: "box", material: "bodyDark", pos: [0, 6.4, 0], size: [6.8, 0.7, 8.4] },
  { name: "seamShoulder", shape: "box", material: "bodyDark", pos: [0, 11.6, 3.2], size: [6.8, 0.6, 0.7], rotZ: 0.12 },
  { name: "seamLeg", shape: "box", material: "bodyDark", pos: [0, 5.2, 2.2], size: [3.8, 0.6, 3.6] },
  { name: "chestSpark", shape: "sphere", material: "spark", pos: [3.3, 9.6, 0], size: [1.4, 1.4, 1.4] },
  { name: "head", shape: "sphere", material: "body", pos: [0.4, 14.6, 0], size: [6.2, 5.4, 6] },
  { name: "headSeam", shape: "box", material: "bodyDark", pos: [1.2, 14.8, 1.4], size: [4.6, 0.5, 0.5], rotZ: 1.2 },
  { name: "eyeLeft", shape: "sphere", material: "glowEye", pos: [3.2, 15, 1.4], size: [1.1, 1.1, 1.1] },
  { name: "eyeRight", shape: "sphere", material: "glowEye", pos: [3.2, 15, -1.4], size: [1.1, 1.1, 1.1] },
];

/** Frightened Franky: slumped and hunched forward, spark dim (small), plain eyes. */
export const FRANKY_FRIGHTENED_PARTS: readonly Part[] = [
  { name: "legLong", shape: "box", material: "body", pos: [-0.4, 2.8, 2.2], size: [3.4, 5.6, 3.2] },
  { name: "legShort", shape: "box", material: "bodyDark", pos: [-0.4, 1.8, -2.4], size: [3.8, 3.6, 3.6] },
  { name: "torso", shape: "box", material: "body", pos: [0.6, 7.2, 0], size: [6.4, 5, 8], rotZ: -0.25 },
  { name: "armBig", shape: "box", material: "bodyDark", pos: [2.2, 4.6, 5.6], size: [3.6, 6, 3.4], rotZ: -0.35 },
  { name: "armSmall", shape: "box", material: "body", pos: [2, 6.4, -5.2], size: [2.4, 3.6, 2.4], rotZ: -0.35 },
  { name: "seamBelt", shape: "box", material: "bodyDark", pos: [0.2, 5, 0], size: [6.8, 0.7, 8.4], rotZ: -0.25 },
  { name: "chestSpark", shape: "sphere", material: "spark", pos: [3.4, 7, 0], size: [0.6, 0.6, 0.6] },
  { name: "head", shape: "sphere", material: "body", pos: [3.6, 9.6, 0], size: [6.2, 5, 6] },
  { name: "headSeam", shape: "box", material: "bodyDark", pos: [4.4, 9.8, 1.4], size: [4.4, 0.5, 0.5], rotZ: 1.2 },
  { name: "eyeLeft", shape: "sphere", material: "eye", pos: [6.4, 9.8, 1.4], size: [1.4, 1.4, 1.4] },
  { name: "eyeRight", shape: "sphere", material: "eye", pos: [6.4, 9.8, -1.4], size: [1.4, 1.4, 1.4] },
];

/** Den Franky: a seated block of patchwork, spark off, eyes closed. */
export const FRANKY_DEN_PARTS: readonly Part[] = [
  { name: "seat", shape: "box", material: "body", pos: [0, 1.8, 0], size: [7, 3.6, 8] },
  { name: "armBig", shape: "box", material: "bodyDark", pos: [1.6, 1.6, 5], size: [3.6, 2.6, 2.6] },
  { name: "armSmall", shape: "box", material: "body", pos: [1.2, 1.4, -4.8], size: [2.4, 2, 2] },
  { name: "seamBelt", shape: "box", material: "bodyDark", pos: [0, 2.4, 0], size: [7.4, 0.6, 8.4] },
  { name: "head", shape: "sphere", material: "body", pos: [0.8, 4.6, 0], size: [5.4, 3.8, 5.4] },
  { name: "headSeam", shape: "box", material: "bodyDark", pos: [1.6, 4.8, 1.2], size: [3.8, 0.4, 0.4], rotZ: 1.2 },
];

export const FRANKY_PARTS: MonsterPartSet = {
  active: FRANKY_ACTIVE_PARTS,
  frightened: FRANKY_FRIGHTENED_PARTS,
  den: FRANKY_DEN_PARTS,
};
