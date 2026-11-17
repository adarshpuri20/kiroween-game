// Mummie (mummy): original folklore design. A stooped sand-coloured figure with proud lathe ring bands,
// arms held forward and one bare glowing eye gap, and trailing wrap geometry at the arms.
// No film wrapping pattern. Authored to footprint-table.ts (slot 2).
// Front is +z, feet on y = 0. Frightened and den Forms are pale with no glowing parts.
import { FOOTPRINT_M, HEIGHTS_M } from "../footprint-table";
import { blob, darkEye, lathe, mk, BAND, LIMB, type V3 } from "./part-kit";
import type { CharPart, CharSet } from "./parts";

const SAND = "#c8a84b";
const BANDC = "#8a6a20";
const GAP = "#2a1a3a";
const PALE = "#f7f1de";
const PALE_BAND = "#e6dcb0";
const DEEP = "#e3d8b0";

export const MUMMIE_SLOT = 2;

const TILT = 0.35;
const AXIS: V3 = [0, Math.cos(TILT), Math.sin(TILT)];
const BODY_C: V3 = [0, 10, 0.3];

/** Base position of a band of height `h` centred `t` metres along the stooped body axis. */
function along(t: number, h: number): V3 {
  const s = t - h / 2;
  return [BODY_C[0], BODY_C[1] + AXIS[1] * s, BODY_C[2] + AXIS[2] * s];
}

function bodyBand(name: string, t: number): CharPart {
  return lathe(name, BANDC, along(t, 0.9), [2.62, 0.9, 2.2], BAND, { rot: [TILT, 0, 0], outline: false });
}

const ARM_ROT = 1.45;
const ACTIVE: CharPart[] = [
  lathe("legLeft", SAND, [-1.3, 0, -0.2], [1.3, 6.5, 1.3], LIMB),
  lathe("legRight", SAND, [1.3, 0, -0.2], [1.3, 6.5, 1.3], LIMB),
  mk("body", "capsule", SAND, BODY_C, [5.0, 13, 4.2], { rot: [TILT, 0, 0] }),
  bodyBand("bandBody1", -3.5),
  bodyBand("bandBody2", -1.5),
  bodyBand("bandBody3", 0.5),
  bodyBand("bandBody4", 2.5),
  mk("head", "sphere", SAND, [0, 17.5, 2.4], [5.0, 5.0, 5.0]),
  lathe("bandHead", BANDC, [0, 17.9, 2.4], [2.4, 0.7, 2.4], BAND, { outline: false }),
  lathe("armLeft", SAND, [-2.9, 13, 2.2], [1.0, 6.4, 1.0], LIMB, { rot: [ARM_ROT, 0, 0], frontCue: true }),
  lathe("armRight", SAND, [2.9, 13, 2.2], [1.0, 6.4, 1.0], LIMB, { rot: [ARM_ROT, 0, 0], frontCue: true }),
  blob("eyeGap", GAP, [0.8, 17.8, 4.55], [0.95, 0.75, 0.4], { outline: false, accent: true }),
  blob("eye", "#ffb347", [0.8, 17.8, 4.8], [0.42, 0.42, 0.3], { outline: false, bloom: true, accent: true }),
  lathe("wrapLeft", BANDC, [-3.5, 9.0, -1.5], [0.4, 8, 0.4], LIMB, { rot: [-0.3, 0.1, 0], outline: false, accent: true }),
  lathe("wrapRight", BANDC, [3.2, 11.0, -1.2], [0.4, 9, 0.4], LIMB, { rot: [0.2, -0.1, 0], outline: false, accent: true }),
];

const FRIGHT_ARM = Math.PI + 0.93;
const FRIGHTENED: CharPart[] = [
  lathe("legLeft", DEEP, [-2, 0, 0.3], [1.6, 2.6, 1.6], LIMB),
  lathe("legRight", DEEP, [2, 0, 0.3], [1.6, 2.6, 1.6], LIMB),
  mk("body", "capsule", DEEP, [0, 3.8, 0], [7.4, 7, 6.4]),
  lathe("band1", PALE_BAND, [0, 4, 0], [3.8, 0.9, 3.3], BAND, { outline: false }),
  lathe("band2", PALE_BAND, [0, 5, 0], [3.8, 0.9, 3.3], BAND, { outline: false }),
  lathe("band3", PALE_BAND, [0, 6, 0], [3.8, 0.9, 3.3], BAND, { outline: false }),
  mk("head", "sphere", PALE, [0, 12.3, 0.3], [6.0, 5.4, 5.4]),
  mk("face", "sphere", "#fff8e6", [0, 12.3, 2.4], [3.6, 2.6, 1.6], { accent: true, frontCue: true }),
  darkEye("eyeLeft", [-1.1, 12.8, 2.85], [0.65, 0.7, 0.35]),
  darkEye("eyeRight", [1.1, 12.8, 2.85], [0.65, 0.7, 0.35]),
  lathe("armLeft", PALE, [-3.0, 9.2, 0.8], [0.95, 4.8, 0.95], LIMB, { rot: [0, 0, -FRIGHT_ARM] }),
  lathe("armRight", PALE, [3.0, 9.2, 0.8], [0.95, 4.8, 0.95], LIMB, { rot: [0, 0, FRIGHT_ARM] }),
];

const DEN: CharPart[] = [
  mk("body", "capsule", PALE, [-1.75, 2.2, 0], [4.4, 8.9, 4.0], { rot: [0, 0, Math.PI / 2] }),
  lathe("band1", PALE_BAND, [-4.0, 2.2, 0], [2.02, 0.8, 1.9], BAND, { rot: [0, 0, Math.PI / 2], outline: false }),
  lathe("band2", PALE_BAND, [-2.8, 2.2, 0], [2.02, 0.8, 1.9], BAND, { rot: [0, 0, Math.PI / 2], outline: false }),
  lathe("band3", PALE_BAND, [-1.6, 2.2, 0], [2.02, 0.8, 1.9], BAND, { rot: [0, 0, Math.PI / 2], outline: false }),
  mk("head", "sphere", PALE, [3.7, 2.4, 0.2], [4.8, 4.6, 4.4]),
  mk("face", "sphere", "#fff8e6", [3.9, 2.5, 2.2], [2.6, 1.8, 1.4], { accent: true, frontCue: true }),
];

export const MUMMIE_SET: CharSet = {
  active: ACTIVE,
  frightened: FRIGHTENED,
  den: DEN,
  heightM: { active: HEIGHTS_M[MUMMIE_SLOT]!, frightened: 15, den: 4.7 },
  footprintM: { ...FOOTPRINT_M[MUMMIE_SLOT]! },
};
