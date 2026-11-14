// IP review (Q2, Forest to confirm): bandage wraps are the defining folklore trait of a mummy, so they are free to
// use. Mummie is a stack of discs with offset dark bands and glowing lime eyes in a dark gap, with no tomb dressing,
// no headdress and no film-specific face, so it copies no studio design. Checked by tests/ip-monsters.test.ts.
// Mummie: slow, upright bandage tower. Original design built from primitives, no external asset.
// IP note: a stack of wrapped discs with a dark offset band is generic bandage folklore, not a studio film design.
// Part-list conventions follow Wolfy's: "body" and "bodyDark" take the tint when frightened, "glowEye" is lime.
import type { MonsterPartSet, Part } from "./monster-parts";

/** Active Mummie: four stacked beige discs, offset dark bands, one arm stub, lime eyes in a dark gap. */
export const MUMMIE_ACTIVE_PARTS: readonly Part[] = [
  { name: "discFoot", shape: "cylinder", material: "body", pos: [0, 2, 0], size: [8, 4, 8] },
  { name: "discLow", shape: "cylinder", material: "body", pos: [0.3, 5.5, 0], size: [7.4, 3.4, 7.4] },
  { name: "discMid", shape: "cylinder", material: "body", pos: [-0.3, 8.8, 0], size: [8, 3.2, 8] },
  { name: "discHead", shape: "cylinder", material: "body", pos: [0, 12, 0], size: [7, 3.2, 7] },
  { name: "bandLow", shape: "cylinder", material: "bodyDark", pos: [0.8, 7.2, 0], size: [8.2, 0.9, 8.2] },
  { name: "bandHigh", shape: "cylinder", material: "bodyDark", pos: [-0.8, 10.5, 0], size: [8.4, 0.9, 8.4] },
  { name: "armStub", shape: "box", material: "body", pos: [4.2, 8.2, 4.4], size: [5, 1.8, 1.8], rotZ: -0.2 },
  { name: "eyeGap", shape: "box", material: "bodyDark", pos: [3.2, 12.4, 0], size: [1.8, 1.8, 5.2] },
  { name: "eyeLeft", shape: "sphere", material: "glowEye", pos: [4.1, 12.4, 1.4], size: [1.2, 1.2, 1.2] },
  { name: "eyeRight", shape: "sphere", material: "glowEye", pos: [4.1, 12.4, -1.4], size: [1.2, 1.2, 1.2] },
];

/** Frightened Mummie: a round bandage ball with a loose strip trailing off it. Eyes are plain, not glowing. */
export const MUMMIE_FRIGHTENED_PARTS: readonly Part[] = [
  { name: "ball", shape: "sphere", material: "body", pos: [0, 4.8, 0], size: [9.6, 9.2, 9.6] },
  { name: "wrapLow", shape: "cylinder", material: "bodyDark", pos: [0.4, 3.4, 0], size: [9.2, 0.8, 9.2] },
  { name: "wrapHigh", shape: "cylinder", material: "bodyDark", pos: [-0.4, 6.4, 0], size: [8.6, 0.8, 8.6] },
  { name: "looseStrip", shape: "box", material: "bodyDark", pos: [6.2, 2.2, 1.2], size: [5, 0.5, 1.6], rotZ: -0.7 },
  { name: "eyeLeft", shape: "sphere", material: "eye", pos: [4.4, 5.6, 1.5], size: [1.5, 1.5, 1.5] },
  { name: "eyeRight", shape: "sphere", material: "eye", pos: [4.4, 5.6, -1.5], size: [1.5, 1.5, 1.5] },
];

/** Den Mummie: a flat wrapped lump, eyes closed (no glow). */
export const MUMMIE_DEN_PARTS: readonly Part[] = [
  { name: "lump", shape: "sphere", material: "body", pos: [0, 1.8, 0], size: [10, 3.6, 8.4] },
  { name: "wrapLeft", shape: "cylinder", material: "bodyDark", pos: [-1.6, 2.2, 0], size: [8, 0.7, 8] },
  { name: "wrapRight", shape: "cylinder", material: "bodyDark", pos: [1.8, 1.8, 0], size: [7.4, 0.7, 7.4] },
  { name: "endStrip", shape: "box", material: "bodyDark", pos: [5.2, 0.4, 2.2], size: [3.4, 0.5, 1.4], rotZ: 0.15 },
];

export const MUMMIE_PARTS: MonsterPartSet = {
  active: MUMMIE_ACTIVE_PARTS,
  frightened: MUMMIE_FRIGHTENED_PARTS,
  den: MUMMIE_DEN_PARTS,
};
