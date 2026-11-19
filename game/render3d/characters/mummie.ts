// Mummie (mummy): original folklore design. A stooped sand-coloured figure with proud lathe ring bands,
// arms held forward and one bare glowing eye gap, and trailing wrap geometry at the arms.
// No film wrapping pattern. Authored to footprint-table.ts (slot 2).
// Front is +z, feet on y = 0. Frightened and den Forms are pale with no glowing parts.
import { FOOTPRINT_M, HEIGHTS_M } from "../footprint-table";
import { blob, darkEye, lathe, mk, splitLeg, BAND, LIMB, type V3 } from "./part-kit";
import type { CharPart, CharSet } from "./parts";

const SAND = "#c8a84b";
const BANDC = "#8a6a20";
const WRAP = "#ead9a0";
const GAP = "#2a1a3a";
const PALE = "#f7f1de";
const PALE_BAND = "#e6dcb0";
const DEEP = "#e3d8b0";

export const MUMMIE_SLOT = 2;

// Task 3.23 second pass (Forest 2026-11-17 21:54): Mummie is tall, stiff and slightly tilted, 25 m (was 20 m). The
// forward lean is 0.15 rad (was 0.28), so the figure reads as a stiff column rather than a stoop.
const TILT = 0.15;
const AXIS: V3 = [0, Math.cos(TILT), Math.sin(TILT)];
const BODY_C: V3 = [0, 12.8, 0.3];

/** Base position of a band of height `h` centred `t` metres along the stooped body axis. */
function along(t: number, h: number): V3 {
  const s = t - h / 2;
  return [BODY_C[0], BODY_C[1] + AXIS[1] * s, BODY_C[2] + AXIS[2] * s];
}

function bodyBand(name: string, t: number): CharPart {
  return lathe(name, BANDC, along(t, 0.9), [2.52, 0.9, 2.12], BAND, { rot: [TILT, 0, 0], outline: false });
}

/** Two legs (left, then right: limb slots 0 and 1), each a thigh and a shin split at the knee (task 15.2). */
function biped(name: string, colour: string, x: number, z: number, radius: number, len: number): CharPart[] {
  const one = (side: 1 | -1, slot: 0 | 1) => splitLeg({
    name: `${name}${side === 1 ? "Right" : "Left"}`, colour, base: [side * x, 0, z], size: [radius, len, radius], profile: LIMB,
    slot, fwdZ: true, sign: 0,
  });
  return [...one(-1, 0), ...one(1, 1)];
}

/** Rig of a wrap: a one-bone limb about its shoulder attachment (forward z, up y). */
function wrapRig(slot: 2 | 3, lat: number, y: number): CharPart["rig"] {
  return { kind: 0, pivot: [-1.4, y], limb: { slot, segment: 0, knee: [-1.4, y], ankle: [-1.4, y], lat } };
}

const ARM_ROT = 1.2;
const ACTIVE: CharPart[] = [
  ...biped("leg", SAND, 1.3, -0.2, 1.3, 8.5),
  mk("body", "capsule", SAND, BODY_C, [4.8, 16.5, 4.0], { rot: [TILT, 0, 0] }),
  bodyBand("bandBody1", -5),
  bodyBand("bandBody2", -2),
  bodyBand("bandBody3", 1),
  bodyBand("bandBody4", 4),
  mk("head", "sphere", SAND, [0, 22.6, 1.95], [5.8, 5.8, 5.0]),
  lathe("bandHead", BANDC, [0, 23.0, 1.95], [2.8, 0.7, 2.4], BAND, { outline: false }),
  lathe("armLeft", SAND, [-2.9, 17.4, 1.2], [1.0, 3.5, 1.0], LIMB, { rot: [ARM_ROT, 0, 0], frontCue: true }),
  lathe("armRight", SAND, [2.9, 17.4, 1.2], [1.0, 3.5, 1.0], LIMB, { rot: [ARM_ROT, 0, 0], frontCue: true }),
  blob("eyeGap", GAP, [0.8, 22.8, 4.0], [0.95, 0.75, 0.4], { outline: false, accent: true, frontCue: true }),
  blob("eye", "#ffb347", [0.8, 22.8, 4.2], [0.42, 0.42, 0.3], { outline: false, bloom: true, accent: true }),
  // Loose bandage ends trail from the shoulders, kept inside the footprint-table width and in a pale tone
  // so the upper third stays lighter than the lower third.
  // Task 3.23: two streamers of different length trail down and back from the shoulders, breaking the outline.
  // The built front-to-back depth counts toward the footprint, so the streamers trail only as far as the front allows.
  // Task 15.4: each wrap hangs from its shoulder as a one-bone limb (slots 2 and 3, not contacts) that lags the step.
  lathe("wrapLeft", WRAP, [-3.5, 18.6, -1.4], [0.4, 9, 0.4], LIMB, { rot: [Math.PI + 0.26, 0.1, 0], outline: false, accent: true, rig: wrapRig(2, -3.5, 18.6) }),
  lathe("wrapRight", WRAP, [3.2, 20, -1.4], [0.4, 10.5, 0.4], LIMB, { rot: [Math.PI + 0.18, -0.1, 0], outline: false, accent: true, rig: wrapRig(3, 3.2, 20) }),
];

const FRIGHT_ARM = Math.PI + 0.3;
const FRIGHTENED: CharPart[] = [
  ...biped("leg", DEEP, 2, 0.3, 1.6, 2.6),
  mk("body", "capsule", DEEP, [0, 4.2, 0], [5.6, 8, 5.0]),
  lathe("band1", PALE_BAND, [0, 4, 0], [2.8, 0.9, 2.5], BAND, { outline: false }),
  lathe("band2", PALE_BAND, [0, 5, 0], [2.8, 0.9, 2.5], BAND, { outline: false }),
  lathe("band3", PALE_BAND, [0, 6, 0], [2.8, 0.9, 2.5], BAND, { outline: false }),
  mk("head", "sphere", PALE, [0, 12.3, 0.3], [6.6, 5.4, 5.8]),
  mk("face", "sphere", "#fff8e6", [0, 12.3, 2.4], [3.6, 2.6, 1.6], { accent: true, frontCue: true }),
  darkEye("eyeLeft", [-1.1, 12.8, 2.85], [0.65, 0.7, 0.35]),
  darkEye("eyeRight", [1.1, 12.8, 2.85], [0.65, 0.7, 0.35]),
  lathe("armLeft", PALE, [-2.0, 9.2, 0.8], [0.95, 3.4, 0.95], LIMB, { rot: [0, 0, -FRIGHT_ARM] }),
  lathe("armRight", PALE, [2.0, 9.2, 0.8], [0.95, 3.4, 0.95], LIMB, { rot: [0, 0, FRIGHT_ARM] }),
];

const DEN: CharPart[] = [
  mk("body", "capsule", PALE, [-0.9, 2.2, 0], [4.4, 5.6, 4.0], { rot: [0, 0, Math.PI / 2] }),
  lathe("band1", PALE_BAND, [-1.5, 2.2, 0], [2.02, 0.6, 1.9], BAND, { rot: [0, 0, Math.PI / 2], outline: false }),
  lathe("band2", PALE_BAND, [-0.8, 2.2, 0], [2.02, 0.6, 1.9], BAND, { rot: [0, 0, Math.PI / 2], outline: false }),
  lathe("band3", PALE_BAND, [-0.1, 2.2, 0], [2.02, 0.6, 1.9], BAND, { rot: [0, 0, Math.PI / 2], outline: false }),
  mk("head", "sphere", PALE, [2.0, 2.4, 0.2], [4.4, 4.6, 4.2]),
  mk("face", "sphere", "#fff8e6", [2.2, 2.5, 2.1], [2.4, 1.8, 1.4], { accent: true, frontCue: true }),
];

export const MUMMIE_SET: CharSet = {
  active: ACTIVE,
  frightened: FRIGHTENED,
  den: DEN,
  heightM: { active: HEIGHTS_M[MUMMIE_SLOT]!, frightened: 15, den: 4.7 },
  footprintM: { ...FOOTPRINT_M[MUMMIE_SLOT]! },
};
