// Wolfy, the werewolf: pure part lists for the active, frightened and den Forms (visual-pipeline-characters task 3.4).
// No Three.js import. Frame: y up, feet at y = 0, the model faces +x (the axis the rigs swing in), z is across the street.
// Original folklore design: a hunched, upright red werewolf with a long muzzle, pointed ears, long forelimbs
// reaching the ground and claws. No studio film face, no torn-shirt look. Saturated and darker than the light, creamy
// Woody, and an upright narrow silhouette against Woody's long low one.
// Colour (task 3.10): fur #e54f00 (hue 20.7 deg, L 0.449), about 8 deg redder than the pumpkin reward orange
// #ff9a3c (hue 28.9 deg) and the old #e06900 (hue 28.2 deg). #d0400c (hue 16, L 0.43) was tried first but fell short
// of the CPU contrast tests (asphalt 3:1, mean Value 0.30), so hue and lightness moved to the brightest red the L cap
// 0.45 allows. Hue band 5-30 deg, fur L <= 0.45.
// Heights: the active height and every footprint come from footprint-table.ts (slot 0). The table has no
// frightened or den height, so those two are authored here (frightened about 0.75 of active, den low and flat).
import { FOOTPRINT_M, HEIGHTS_M } from "../footprint-table";
import { squashXY } from "./part-kit";
import type { CharPart, CharSet } from "./parts";

export const WOLFY_COLOURS = {
  fur: "#e54f00",
  furDark: "#a63800",
  glowEye: "#b8f53c",
  eye: "#2a1745",
  /** Frightened Form: near white, tinted by the material. */
  pale: "#d9ddd5",
  paleHead: "#f6f8f4",
  paleDark: "#eceee8",
  /** Den Form: light and plain (the sleepy tint only desaturates). */
  den: "#e2cdb4",
  denDark: "#c9ad8c",
} as const;

const C = WOLFY_COLOURS;
const FOOT = FOOTPRINT_M[0]!;
const ACTIVE_H = HEIGHTS_M[0]!;
export const WOLFY_FRIGHTENED_HEIGHT_M = 13.5;
export const WOLFY_DEN_HEIGHT_M = 8;

/** Thigh: open at the hip (inside the body), tapering to a closed point at the knee joint. */
const THIGH: CharPart["lathe"] = [[1, 0], [0.9, 0.7], [0.01, 1]];
/** Shin: rounded cap at the joint, narrowing toward the hock. */
const SHIN: CharPart["lathe"] = [[0.01, 0], [1, 0.12], [0.6, 1]];
/** Foot: a closed spindle that ends in the toe point. */
const FOOT_LATHE: CharPart["lathe"] = [[0.01, 0], [1, 0.25], [0.01, 1]];
const POINT_EAR: CharPart["lathe"] = [[1, 0], [0.55, 0.55], [0.01, 1]];
const DROOP_EAR: CharPart["lathe"] = [[0.01, 0], [1, 0.25], [0.8, 0.8], [0.01, 1]];
const EYE_DISC: CharPart["lathe"] = [[0.01, 0], [0.9, 0.3], [0.9, 0.7], [0.01, 1]];
const ARM: CharPart["lathe"] = [[0.6, 0], [0.8, 0.1], [0.7, 0.5], [1, 0.85], [0.9, 1]];
const CLAW: CharPart["lathe"] = [[1, 0], [0.01, 1]];

// Digitigrade hind legs (task 3.16). All three parts of a leg share the hip pivot and rig kind, so the walk cycle
// swings the whole leg as one piece and the bends stay put. Side view (x forward, y up):
// thigh: hip (-1, 8) forward and down to the joint (0.9, 4.8); shin: back and down to the hock (-0.9, 0.85), the
// rearmost point of the leg; foot: forward and slightly down from the hock to the toe tip, resting on the toes.
export const LEG_HIP: readonly [number, number] = [-1, 8];
export const LEG_JOINT: readonly [number, number] = [0.9, 4.8];
export const LEG_HOCK: readonly [number, number] = [-0.9, 0.85];
/** The foot points this far below +x (radians), so the toe tip meets the ground. */
const FOOT_DROP = 0.2;
const FOOT_LEN = 2.6;
const FOOT_RADIUS = 0.7;
const LEG_Z = 1.8;

/** A lathe limb from point a to point b in the x-y plane (rotation about z). */
function limb(
  name: string, side: 1 | -1, a: readonly [number, number], b: readonly [number, number], radius: number,
  lathe: CharPart["lathe"], outline: boolean, segment: 0 | 1 | 2,
): CharPart {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  return {
    name, shape: "lathe", colour: C.furDark, pos: [a[0], a[1], side * LEG_Z], size: [radius, Math.hypot(dx, dy), radius],
    rot: [0, 0, Math.atan2(-dx, dy)], radial: 16, outline, lathe,
    // Limb slot 0 is the left leg, slot 1 the right (task 15.2): thigh about the hip, shin about the knee, foot about the hock.
    rig: {
      kind: side === 1 ? 1 : -1, pivot: LEG_HIP,
      limb: { slot: side === 1 ? 0 : 1, segment, knee: LEG_JOINT, ankle: LEG_HOCK, lat: side * LEG_Z },
    },
  };
}

function legParts(side: 1 | -1): CharPart[] {
  const s = side === 1 ? "Left" : "Right";
  const toe: [number, number] = [LEG_HOCK[0] + FOOT_LEN * Math.cos(FOOT_DROP), LEG_HOCK[1] - FOOT_LEN * Math.sin(FOOT_DROP)];
  return [
    limb(`thigh${s}`, side, LEG_HIP, LEG_JOINT, 1.3, THIGH, true, 0),
    limb(`shin${s}`, side, LEG_JOINT, LEG_HOCK, 0.85, SHIN, true, 1),
    limb(`foot${s}`, side, LEG_HOCK, toe, FOOT_RADIUS, FOOT_LATHE, false, 2),
  ];
}

function pointEar(name: string, side: 1 | -1): CharPart {
  return {
    name, shape: "lathe", colour: C.furDark, pos: [2.6, 18, side * 1.4], size: [1.3, 4, 1.3],
    radial: 16, outline: true, lathe: POINT_EAR, rig: { kind: 3, pivot: [2.6, 18] },
  };
}

function glowEye(name: string, side: 1 | -1): CharPart {
  return {
    name, shape: "sphere", colour: C.glowEye, pos: [5.0, 17.8, side * 1.2], size: [1.3, 1.3, 1.3],
    radial: 16, outline: false, bloom: true, accent: true,
  };
}

/** Arm geometry: the paw end (part position) sits just above the ground, the shoulder end is up under the hump. */
const ARM_PAW: readonly [number, number] = [3.4, 2.2];
/** The arms set the across-the-street footprint: 2 x (ARM_Z + arm radius 1.1) = FOOT.active. */
const ARM_Z = FOOT.active / 2 - 1.1;

/** Long forelimb hanging from the shoulder to the ground; the paw end is at the part position. */
function arm(name: string, side: 1 | -1): CharPart {
  return {
    name, shape: "lathe", colour: C.furDark, pos: [ARM_PAW[0], ARM_PAW[1], side * ARM_Z], size: [1.1, 12.5, 1.1], rot: [0, 0, 0.1],
    radial: 16, outline: true, lathe: ARM,
  };
}

/** Cone pointing down from the front of the paw (rot PI flips the lathe, so the part position is the claw base). */
function claw(name: string, side: 1 | -1, i: number): CharPart {
  return {
    name, shape: "lathe", colour: C.furDark, pos: [ARM_PAW[0] + 0.5, ARM_PAW[1] + 0.1, side * ARM_Z + (i - 2) * 0.6], size: [0.35, 1.5, 0.35],
    rot: [Math.PI, 0, 0], radial: 16, outline: false, lathe: CLAW,
  };
}

/**
 * Task 3.23 second pass (Forest 2026-11-17 21:54): Wolfy is the lowest monster, 18 m (was 22 m). The part list below is
 * authored at 22 m and squashed in x and y by this factor (z, the across-the-street width, is kept), so Wolfy gets
 * lower and longer: a hunched wedge. Every pivot, leg angle and claw position moves with it.
 */
export const WOLFY_AUTHORED_HEIGHT_M = 22;
export const WOLFY_SQUASH = ACTIVE_H / WOLFY_AUTHORED_HEIGHT_M;
/** Frightened Form squash (was 16.5 m tall, now about 0.75 of the active height). */
export const WOLFY_FRIGHTENED_SQUASH = WOLFY_FRIGHTENED_HEIGHT_M / 16.5;

const AUTHORED_ACTIVE: readonly CharPart[] = [
  { name: "body", shape: "capsule", colour: C.fur, pos: [0, 9.5, 0], size: [4.6, 10, 4.4], rot: [0, 0, -0.15], radial: 16, outline: true },
  { name: "hump", shape: "sphere", colour: C.fur, pos: [1.2, 15, 0], size: [5.6, 5.4, 6.4], radial: 16, outline: true },
  ...legParts(1),
  ...legParts(-1),
  arm("armLeft", 1),
  arm("armRight", -1),
  claw("clawL1", 1, 1), claw("clawL2", 1, 2), claw("clawL3", 1, 3),
  claw("clawR1", -1, 1), claw("clawR2", -1, 2), claw("clawR3", -1, 3),
  { name: "head", shape: "sphere", colour: C.fur, pos: [3.2, 17.2, 0], size: [5.4, 5.2, 5.2], radial: 16, outline: true },
  { name: "snout", shape: "sphere", colour: C.furDark, pos: [6, 16.6, 0], size: [5.8, 2.2, 2.2], radial: 16, outline: true, accent: true, frontCue: true },
  pointEar("earLeft", 1),
  pointEar("earRight", -1),
  glowEye("eyeLeft", 1),
  glowEye("eyeRight", -1),
];

export const WOLFY_ACTIVE: readonly CharPart[] = AUTHORED_ACTIVE.map((p) => squashXY(p, WOLFY_SQUASH));

function droopEar(name: string, side: 1 | -1): CharPart {
  return {
    name, shape: "lathe", colour: C.paleDark, pos: [3.6, 14, side * 2.0], size: [1.2, 4.2, 1.2],
    rot: [Math.PI - side * 0.25, 0, 0], radial: 16, outline: true, lathe: DROOP_EAR, rig: { kind: 3, pivot: [3.6, 14] },
  };
}

function bigEye(name: string, side: 1 | -1): CharPart {
  // Big round dark disc facing +x (lathe): few vertices, so the dark eyes do not dominate the vertex-colour gradient.
  return {
    name, shape: "lathe", colour: C.eye, pos: [7.4, 13.4, side * 1.9], size: [1.3, 1.2, 1.3], rot: [0, 0, -Math.PI / 2],
    radial: 16, outline: false, accent: true, lathe: EYE_DISC,
  };
}

/** Squat and wide, ears down, big round eyes that do not glow, near-white colours. */
const AUTHORED_FRIGHTENED: readonly CharPart[] = [
  { name: "body", shape: "sphere", colour: C.pale, pos: [0, 5.5, 0], size: [9.5, 11, 6.4], radial: 16, outline: true },
  { name: "head", shape: "sphere", colour: C.paleHead, pos: [4.2, 12.6, 0], size: [7.6, 7.8, FOOT.frightened], radial: 16, outline: true },
  { name: "snout", shape: "sphere", colour: C.paleDark, pos: [8.4, 12, 0], size: [3, 2.2, 2.6], radial: 16, outline: true, accent: true, frontCue: true },
  droopEar("earLeft", 1),
  droopEar("earRight", -1),
  bigEye("eyeLeft", 1),
  bigEye("eyeRight", -1),
];
export const WOLFY_FRIGHTENED: readonly CharPart[] = AUTHORED_FRIGHTENED.map((p) => squashXY(p, WOLFY_FRIGHTENED_SQUASH));

/** Curled up asleep: low and flat, eyes closed, no glowing part. */
export const WOLFY_DEN: readonly CharPart[] = [
  { name: "body", shape: "sphere", colour: C.den, pos: [0, 3.2, 0], size: [10, 6.4, FOOT.den], radial: 16, outline: true },
  { name: "head", shape: "sphere", colour: C.den, pos: [5, 3.2, 0], size: [5.6, 5, 5], radial: 16, outline: true },
  { name: "snout", shape: "sphere", colour: C.denDark, pos: [7.6, 3, 0], size: [2.4, 1.8, 2.2], radial: 16, outline: true, accent: true, frontCue: true },
  { name: "earLeft", shape: "lathe", colour: C.denDark, pos: [4.2, 5, 1.5], size: [1.2, 3, 1.2], radial: 16, outline: true, lathe: POINT_EAR, rig: { kind: 3, pivot: [4.2, 5] } },
  { name: "earRight", shape: "lathe", colour: C.denDark, pos: [4.2, 5, -1.5], size: [1.2, 3, 1.2], radial: 16, outline: true, lathe: POINT_EAR, rig: { kind: 3, pivot: [4.2, 5] } },
];

export const WOLFY: CharSet = {
  active: WOLFY_ACTIVE,
  frightened: WOLFY_FRIGHTENED,
  den: WOLFY_DEN,
  heightM: { active: ACTIVE_H, frightened: WOLFY_FRIGHTENED_HEIGHT_M, den: WOLFY_DEN_HEIGHT_M },
  footprintM: { active: FOOT.active, frightened: FOOT.frightened, den: FOOT.den },
};
