// Franky (Frankenstein's creature, folklore): original electric-blue patchwork design. A broad rounded-box torso
// with panels and dark stitched seams, a round head with a hair tuft, mismatched round ears and a glowing
// chest spark. Blue skin only, no neck hardware, no flat-top head. Authored to footprint-table.ts (slot 3).
// Front is +z, feet on y = 0. Frightened and den Forms are pale with no glowing parts.
import { FOOTPRINT_M, HEIGHTS_M } from "../footprint-table";
import { blob, darkEye, glowEye, lathe, mk, CONE, DOME3, LIMB4, SPINDLE } from "./part-kit";
import type { CharPart, CharSet } from "./parts";

const BLUE = "#3f7bff";
const PANEL_A = "#2f5fd0";
const PANEL_B = "#6f9bff";
const PANEL_C = "#9db8ff";
const SEAM = "#10244f";
const SPARK = "#9fe0ff";
const HAIR = "#1d3f9c";
const FACE = "#bcd0ff";
const PALE = "#e9efff";
const PALE_2 = "#d6e0fb";

export const FRANKY_SLOT = 3;
const HALF_PI = Math.PI / 2;

/** A panel patch: a flat dome lying on the torso front (its axis points to +z). */
function panel(name: string, colour: string, x: number, y: number): CharPart {
  return lathe(name, colour, [x, y, 2.95], [1.9, 0.4, 1.5], DOME3, { rot: [HALF_PI, 0, 0] });
}

function seam(name: string, x: number, y: number, len: number): CharPart {
  return lathe(name, SEAM, [x, y, 3.02], [0.18, len, 0.18], SPINDLE, { outline: false, accent: true });
}

const ACTIVE: CharPart[] = [
  lathe("legLeft", PANEL_A, [-1.9, 0, 0], [1.5, 7, 1.5], LIMB4),
  lathe("legRight", PANEL_A, [1.9, 0, 0], [1.5, 7, 1.5], LIMB4),
  mk("body", "roundedBox", BLUE, [0, 11.2, 0], [8.4, 9.5, 6.0]),
  panel("panelA", PANEL_A, -2.2, 12.2),
  panel("panelB", PANEL_B, 2.3, 13.8),
  panel("panelC", PANEL_C, 2.2, 9.6),
  seam("seamLeft", -0.6, 9.2, 5.8),
  seam("seamRight", 0.4, 9.4, 5.5),
  lathe("seamShoulder", SEAM, [-2.6, 15.0, 3.02], [0.18, 5.2, 0.18], SPINDLE, { rot: [0, 0, -HALF_PI], outline: false, accent: true }),
  blob("spark", SPARK, [0, 12.2, 3.1], [0.65, 0.65, 0.4], { outline: false, bloom: true, accent: true }),
  // Arms swing forward (+z) from the shoulder, so the side view differs front to back (Requirement 19.5).
  lathe("armLeft", BLUE, [-5.0, 15, 0], [1.6, 7, 1.6], LIMB4, { rot: [Math.PI - 0.7, 0, 0], frontCue: true }),
  lathe("armRight", BLUE, [5.0, 15, 0], [1.6, 7, 1.6], LIMB4, { rot: [Math.PI - 0.7, 0, 0], frontCue: true }),
  lathe("boltLeft", "#10244f", [-2.4, 15.5, 0], [0.6, 2.8, 0.6], SPINDLE, { rot: [0, 0, 0.26], outline: false }),
  lathe("boltRight", "#10244f", [2.4, 15.5, 0], [0.6, 2.8, 0.6], SPINDLE, { rot: [0, 0, -0.26], outline: false }),
  mk("boltTipLeft", "sphere", SPARK, [-2.4, 17.2, 0], [0.4, 0.4, 0.4], { radial: 8, outline: false, bloom: true, accent: true }),
  mk("boltTipRight", "sphere", SPARK, [2.4, 17.2, 0], [0.4, 0.4, 0.4], { radial: 8, outline: false, bloom: true, accent: true }),
  mk("head", "sphere", BLUE, [0, 19, 0], [6.4, 6.2, 6.0]),
  blob("face", FACE, [0, 19, 2.2], [2.1, 1.9, 1.1], { outline: false, accent: true, frontCue: true }),
  glowEye("eyeLeft", [-1.2, 19.6, 3.2], [0.5, 0.55, 0.3]),
  glowEye("eyeRight", [1.2, 19.6, 3.2], [0.5, 0.55, 0.3]),
  blob("earLeft", PANEL_B, [-3.4, 19.2, 0], [0.85, 0.85, 0.5], { outline: false }),
  blob("earRight", PANEL_A, [3.5, 19.6, 0], [1.15, 1.15, 0.6], { outline: false }),
  lathe("hairTuft", HAIR, [0, 21.4, 0], [1.3, 2.6, 1.3], CONE),
];

const FRIGHTENED: CharPart[] = [
  lathe("legLeft", "#bccaee", [-1.9, 0, 0], [1.5, 3.6, 1.5], LIMB4),
  lathe("legRight", "#bccaee", [1.9, 0, 0], [1.5, 3.6, 1.5], LIMB4),
  mk("body", "roundedBox", "#cdd9f7", [0, 7.4, 0], [8.4, 8.4, 6.0]),
  seam("seamLeft", -0.6, 6.4, 4.4),
  seam("seamRight", 0.8, 6.6, 4.0),
  lathe("armLeft", PALE, [-3.6, 9.6, 0.5], [1.3, 7.8, 1.3], LIMB4, { rot: [1.35, 0, 0], frontCue: true }),
  lathe("armRight", PALE, [3.6, 9.6, 0.5], [1.3, 7.8, 1.3], LIMB4, { rot: [1.35, 0, 0], frontCue: true }),
  mk("head", "sphere", PALE, [0, 14.6, 0.3], [6.8, 6.8, 6.2]),
  blob("face", "#ffffff", [0, 14.4, 2.5], [2.2, 1.8, 1.2], { outline: false, accent: true, frontCue: true }),
  darkEye("eyeLeft", [-1.3, 15.2, 3.5], [0.7, 0.75, 0.35]),
  darkEye("eyeRight", [1.3, 15.2, 3.5], [0.7, 0.75, 0.35]),
  blob("earLeft", PALE_2, [-3.7, 13.4, 0.3], [0.9, 1.2, 0.55]),
  blob("earRight", PALE_2, [3.8, 13.0, 0.3], [1.15, 1.5, 0.65]),
  lathe("hairTuft", PALE_2, [0, 17.3, 0.3], [0.7, 0.7, 0.7], CONE),
];

const DEN: CharPart[] = [
  mk("body", "roundedBox", PALE, [-1.0, 2.2, 0], [7.6, 4.4, 5.2]),
  mk("head", "sphere", PALE, [3.9, 2.6, 0], [4.6, 4.2, 4.2]),
  blob("face", "#ffffff", [4.0, 2.8, 2.0], [1.3, 0.9, 0.7], { outline: false, accent: true, frontCue: true }),
  blob("earDen", PALE_2, [3.4, 4.0, -0.4], [0.6, 0.6, 0.5]),
];

export const FRANKY_SET: CharSet = {
  active: ACTIVE,
  frightened: FRIGHTENED,
  den: DEN,
  heightM: { active: HEIGHTS_M[FRANKY_SLOT]!, frightened: 18, den: 4.7 },
  footprintM: { ...FOOTPRINT_M[FRANKY_SLOT]! },
};
