// IP review (Q2, Forest to confirm): Drac is a folklore vampire. The hooded wedge cape, pale oval face and two
// small fangs are generic folklore cues. There is no high stand-up collar, no widow's-peak hairline, no slicked
// hair and no formal evening dress, which are the marks of the classic studio film design. The silhouette is a hood
// over a narrow body, not a cape-and-collar figure. Checked by tests/ip-monsters.test.ts.
// Drac's part lists: a tall, narrow figure with a pale oval face under a hood, a hooded wedge cape and two fangs.
// Original design: no collar part and no hairline part. Pure descriptions in Scene_Space metres, model faces +x,
// origin on the ground, built in code only. Material use: body = torso, bodyDark = hood, cape and boots,
// fang = the pale face and fangs (bone white), glowEye = lime eyes (frightened and den use the plain eye material).
import type { MonsterPartSet, Part } from "./monster-parts";

const DRAC_EYES: readonly Part[] = [
  { name: "eyeLeft", shape: "sphere", material: "glowEye", pos: [3.5, 19.8, 1.2], size: [1.1, 1.1, 1.1] },
  { name: "eyeRight", shape: "sphere", material: "glowEye", pos: [3.5, 19.8, -1.2], size: [1.1, 1.1, 1.1] },
];

/** Active Drac: tall narrow body (about 25 high, 8 wide), cape wedges behind, hood over a pale face. */
export const DRAC_ACTIVE_PARTS: readonly Part[] = [
  { name: "body", shape: "box", material: "body", pos: [0.4, 9.5, 0], size: [4.6, 14, 5] },
  { name: "capeUpper", shape: "box", material: "bodyDark", pos: [-2.8, 12.5, 0], size: [1.6, 11, 7.4], rotZ: 0.18 },
  { name: "capeLower", shape: "box", material: "bodyDark", pos: [-4, 6.4, 0], size: [2, 10, 10], rotZ: 0.3 },
  { name: "face", shape: "sphere", material: "fang", pos: [1.4, 19, 0], size: [4.4, 6, 4.6] },
  { name: "hood", shape: "cone", material: "bodyDark", pos: [0, 22.4, 0], size: [6.6, 5.4, 6.6] },
  { name: "hoodBack", shape: "sphere", material: "bodyDark", pos: [-1.6, 19.4, 0], size: [4.4, 6.6, 6.4] },
  { name: "fangLeft", shape: "cone", material: "fang", pos: [3.2, 16.5, 0.8], size: [0.7, 1.6, 0.7], rotZ: Math.PI },
  { name: "fangRight", shape: "cone", material: "fang", pos: [3.2, 16.5, -0.8], size: [0.7, 1.6, 0.7], rotZ: Math.PI },
  { name: "legLeft", shape: "box", material: "bodyDark", pos: [0.8, 1.5, 1.4], size: [2.6, 3, 2] },
  { name: "legRight", shape: "box", material: "bodyDark", pos: [0.8, 1.5, -1.4], size: [2.6, 3, 2] },
  ...DRAC_EYES,
];

/** Frightened Drac: shrunk (about half the height), cape wrapped round the body, hood drooping to the back. */
export const DRAC_FRIGHTENED_PARTS: readonly Part[] = [
  { name: "body", shape: "cylinder", material: "body", pos: [0, 4.4, 0], size: [5.6, 8.8, 5.6] },
  { name: "capeWrap", shape: "cylinder", material: "bodyDark", pos: [0, 3.6, 0], size: [7.2, 6.4, 7.2] },
  { name: "face", shape: "sphere", material: "fang", pos: [1, 10, 0], size: [4.2, 4.6, 4.4] },
  { name: "hood", shape: "cone", material: "bodyDark", pos: [-2.6, 10.4, 0], size: [4.6, 4.6, 4.6], rotZ: 1.9 },
  { name: "eyeLeft", shape: "sphere", material: "eye", pos: [3, 10.4, 1.1], size: [1.4, 1.4, 1.4] },
  { name: "eyeRight", shape: "sphere", material: "eye", pos: [3, 10.4, -1.1], size: [1.4, 1.4, 1.4] },
];

/** Den Drac: a folded cape cocoon, low and boxy, no face and no glow. */
export const DRAC_DEN_PARTS: readonly Part[] = [
  { name: "body", shape: "box", material: "body", pos: [0, 2.2, 0], size: [8.4, 4.4, 6.4] },
  { name: "capeCocoon", shape: "box", material: "bodyDark", pos: [0, 3.2, 0], size: [9.6, 3.6, 7.6], rotZ: 0.08 },
  { name: "capeFold", shape: "box", material: "bodyDark", pos: [0.4, 5.3, 0], size: [5.6, 1.4, 5.4] },
];

export const DRAC_PARTS: MonsterPartSet = {
  active: DRAC_ACTIVE_PARTS,
  frightened: DRAC_FRIGHTENED_PARTS,
  den: DRAC_DEN_PARTS,
};
