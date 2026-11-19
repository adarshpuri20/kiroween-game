// Franky (Frankenstein's creature, folklore): original electric-blue patchwork design. A broad rounded-box torso
// with panels and dark stitched seams, a round head with a hair tuft, mismatched round ears and a glowing
// chest spark. Blue skin only, no neck hardware, no flat-top head. Authored to footprint-table.ts (slot 3).
// Front is +z, feet on y = 0. Frightened and den Forms are pale with no glowing parts.
import { FOOTPRINT_M, HEIGHTS_M } from "../footprint-table";
import { blob, darkEye, glowEye, lathe, mk, splitLeg, CONE, DOME3, LIMB4, SPINDLE } from "./part-kit";
import type { CharPart, CharSet } from "./parts";

const BLUE = "#3f7bff";
const PANEL_A = "#2f5fd0";
const PANEL_B = "#6f9bff";
const PANEL_C = "#9db8ff";
const SEAM = "#10244f";
const SPARK = "#9fe0ff";
const HAIR = "#1d3f9c";
const FACE = "#bcd0ff";
const BOLT = "#a9b8e8";
const PALE = "#e9efff";
const PALE_2 = "#d6e0fb";

export const FRANKY_SLOT = 3;
const HALF_PI = Math.PI / 2;

/** A panel patch: a flat dome lying on the torso front (its axis points to +z). */
function panel(name: string, colour: string, x: number, y: number): CharPart {
  return lathe(name, colour, [x, y, 3.05], [1.9, 0.4, 1.5], DOME3, { rot: [HALF_PI, 0, 0] });
}

function seam(name: string, x: number, y: number, len: number): CharPart {
  return lathe(name, SEAM, [x, y, 3.12], [0.18, len, 0.18], SPINDLE, { outline: false, accent: true });
}

/** A cheap small ellipsoid (a 3-point diamond lathe, 64 triangles) centred on `c` with radii `r`. */
function lite(name: string, colour: string, c: readonly [number, number, number], r: readonly [number, number, number], o: Partial<CharPart>): CharPart {
  return lathe(name, colour, [c[0], c[1] - r[1], c[2]], [r[0], 2 * r[1], r[2]], SPINDLE, o);
}

/** Two legs (left, then right: limb slots 0 and 1), each a thigh and a shin split at the knee (task 15.2). */
function biped(colour: string, radius: number, len: number): CharPart[] {
  const one = (side: 1 | -1, slot: 0 | 1) => splitLeg({
    name: `leg${side === 1 ? "Right" : "Left"}`, colour, base: [side * 1.9, 0, 0], size: [radius, len, radius], profile: LIMB4,
    slot, fwdZ: true, sign: 0,
  });
  return [...one(-1, 0), ...one(1, 1)];
}

// Task 3.23 second pass (Forest 2026-11-17 21:54): Franky is shorter (20 m, was 24 m) and top-heavy: lean legs, a broad
// square block of torso and shoulders, heavy arms and a small head. The footprint stays 9.5 m.
const ACTIVE: CharPart[] = [
  ...biped(PANEL_A, 1.2, 7.2),
  // A deep square block (front to back as well as across), so the side view is a rectangle.
  // Task 9.2 (big heads): the torso narrows to 8.2 m across (was 9.4) and the whole upper body drops 1.4 m, so the
  // head (9.45 m across, ratio 1.15, proposal for Forest) fits under the 20 m height.
  // Task 15.2: 2 corner segments (was 3) pay for the 384 triangles of the leg split; Franky stays under the 4,000 cap.
  mk("body", "roundedBox", BLUE, [0, 9.6, -0.3], [8.2, 8.8, 6.4], { bevelSegments: 2 }),
  panel("panelA", PANEL_A, -2.2, 10.4),
  panel("panelB", PANEL_B, 2.3, 11.8),
  panel("panelC", PANEL_C, 2.2, 7.6),
  seam("seamLeft", -0.6, 7.2, 4.8),
  seam("seamRight", 0.4, 7.4, 4.6),
  lathe("seamShoulder", SEAM, [-2.6, 13.0, 3.12], [0.18, 5.2, 0.18], SPINDLE, { rot: [0, 0, -HALF_PI], outline: false, accent: true }),
  blob("spark", SPARK, [0, 10.2, 3.2], [0.65, 0.65, 0.4], { outline: false, bloom: true, accent: true }),
  // Heavy arms swing forward (+z) from the shoulder, so the side view differs front to back (Requirement 19.5).
  lathe("armLeft", BLUE, [-3.05, 13.0, 0], [1.7, 6.5, 1.7], LIMB4, { rot: [Math.PI - 0.9, 0, 0], frontCue: true }),
  lathe("armRight", BLUE, [3.05, 13.0, 0], [1.7, 6.5, 1.7], LIMB4, { rot: [Math.PI - 0.9, 0, 0], frontCue: true }),
  // Neck bolts (Requirement 1.1): light steel so the upper third stays lighter, glowing tips on top. The bigger head
  // covers the neck, so the bolts lean out from the shoulder and show beside the head, inside the 9.5 m footprint.
  lathe("boltLeft", BOLT, [-3.3, 12.6, 0], [0.55, 1.9, 0.55], SPINDLE, { rot: [0, 0, 0.55], outline: false }),
  lathe("boltRight", BOLT, [3.3, 12.6, 0], [0.55, 1.9, 0.55], SPINDLE, { rot: [0, 0, -0.55], outline: false }),
  lite("boltTipLeft", SPARK, [-4.25, 14.3, 0], [0.35, 0.35, 0.35], { outline: false, bloom: true, accent: true }),
  lite("boltTipRight", SPARK, [4.25, 14.3, 0], [0.35, 0.35, 0.35], { outline: false, bloom: true, accent: true }),
  mk("head", "sphere", BLUE, [0, 15.8, 0], [9.45, 8.2, 5.2]),
  lite("face", FACE, [0, 15.6, 2.0], [3.0, 2.6, 0.9], { outline: false, accent: true, frontCue: true }),
  glowEye("eyeLeft", [-1.8, 16.6, 2.3], [0.8, 0.85, 0.4]),
  glowEye("eyeRight", [1.8, 16.6, 2.3], [0.8, 0.85, 0.4]),
  lite("earLeft", PANEL_B, [-3.95, 15.8, 0], [0.75, 0.75, 0.5], { outline: false }),
  lite("earRight", PANEL_A, [3.7, 16.2, 0], [1.0, 1.0, 0.6], { outline: false }),
  lathe("hairTuft", HAIR, [0, 19.4, 0], [1.3, 0.9, 1.3], CONE),
];

const FRIGHTENED: CharPart[] = [
  ...biped("#bccaee", 1.5, 3.6),
  mk("body", "roundedBox", "#cdd9f7", [0, 7.4, 0], [7.2, 8.4, 6.0], { bevelSegments: 2 }),
  seam("seamLeft", -0.6, 6.4, 4.4),
  seam("seamRight", 0.8, 6.6, 4.0),
  lathe("armLeft", PALE, [-3.0, 9.6, 0.3], [1.3, 5.2, 1.3], LIMB4, { rot: [1.2, 0, 0], frontCue: true }),
  lathe("armRight", PALE, [3.0, 9.6, 0.3], [1.3, 5.2, 1.3], LIMB4, { rot: [1.2, 0, 0], frontCue: true }),
  mk("head", "sphere", PALE, [0, 14.2, 0.3], [8.4, 7.2, 7.4]),
  blob("face", "#ffffff", [0, 14.0, 3.2], [2.6, 2.0, 1.2], { outline: false, accent: true, frontCue: true }),
  darkEye("eyeLeft", [-1.6, 14.8, 3.9], [0.8, 0.85, 0.4]),
  darkEye("eyeRight", [1.6, 14.8, 3.9], [0.8, 0.85, 0.4]),
  blob("earLeft", PALE_2, [-3.3, 13.4, 0.3], [0.9, 1.2, 0.55]),
  blob("earRight", PALE_2, [3.1, 13.0, 0.3], [1.1, 1.4, 0.65]),
  lathe("hairTuft", PALE_2, [0, 17.3, 0.3], [0.7, 0.7, 0.7], CONE),
];

const DEN: CharPart[] = [
  mk("body", "roundedBox", PALE, [-0.6, 2.2, 0], [6.8, 4.4, 5.2]),
  mk("head", "sphere", PALE, [3.0, 2.6, 0], [4.2, 4.2, 4.2]),
  blob("face", "#ffffff", [3.1, 2.8, 2.0], [1.3, 0.9, 0.7], { outline: false, accent: true, frontCue: true }),
  blob("earDen", PALE_2, [2.6, 4.0, -0.4], [0.6, 0.6, 0.5]),
];

export const FRANKY_SET: CharSet = {
  active: ACTIVE,
  frightened: FRIGHTENED,
  den: DEN,
  heightM: { active: HEIGHTS_M[FRANKY_SLOT]!, frightened: 18, den: 4.7 },
  footprintM: { ...FOOTPRINT_M[FRANKY_SLOT]! },
};
