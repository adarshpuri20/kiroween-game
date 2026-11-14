// Wolfy, the werewolf: pure part lists for the active, frightened and den Forms (visual-pipeline-characters task 3.4).
// No Three.js import. Frame: y up, feet at y = 0, the model faces +x (the axis the rigs swing in), z is across the street.
// Original folklore design: a hunched, thin, warm brown wolf with a red scarf. No studio film face, no torn-shirt look.
// Heights: the active height and every footprint come from footprint-table.ts (slot 0). The table has no
// frightened or den height, so those two are authored here (frightened about 0.75 of active, den low and flat).
import { FOOTPRINT_M, HEIGHTS_M } from "../footprint-table";
import type { CharPart, CharSet } from "./parts";

export const WOLFY_COLOURS = {
  fur: "#bd7f40",
  furDark: "#8a5a2c",
  scarf: "#e04848",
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
export const WOLFY_FRIGHTENED_HEIGHT_M = 16.5;
export const WOLFY_DEN_HEIGHT_M = 8;

const LEG: CharPart["lathe"] = [[0.01, 0], [0.9, 0.12], [1, 0.5], [0.85, 1]];
const POINT_EAR: CharPart["lathe"] = [[1, 0], [0.55, 0.55], [0.01, 1]];
const DROOP_EAR: CharPart["lathe"] = [[0.01, 0], [1, 0.25], [0.8, 0.8], [0.01, 1]];
const EYE_DISC: CharPart["lathe"] = [[0.01, 0], [0.9, 0.3], [0.9, 0.7], [0.01, 1]];
const RING: CharPart["lathe"] = [[0.92, 0], [1, 0.3], [1, 0.7], [0.92, 1]];
const SCARF_TAIL: CharPart["lathe"] = [[0.01, 0], [1, 0.1], [0.8, 0.8], [0.01, 1]];

function leg(name: string, side: 1 | -1): CharPart {
  return {
    name, shape: "lathe", colour: C.furDark, pos: [-2, 0, side * 2], size: [1.2, 8, 1.2],
    radial: 16, outline: true, lathe: LEG, rig: { kind: side === 1 ? 1 : -1, pivot: [-2, 8] },
  };
}

function pointEar(name: string, side: 1 | -1): CharPart {
  return {
    name, shape: "lathe", colour: C.furDark, pos: [5.4, 17.6, side * 1.9], size: [1.4, 4.4, 1.4],
    radial: 16, outline: true, lathe: POINT_EAR, rig: { kind: 3, pivot: [5.4, 17.6] },
  };
}

function glowEye(name: string, side: 1 | -1): CharPart {
  return {
    name, shape: "sphere", colour: C.glowEye, pos: [8.4, 17.2, side * 1.5], size: [1.4, 1.4, 1.4],
    radial: 16, outline: false, bloom: true, accent: true,
  };
}

function scarfTail(name: string, side: 1 | -1): CharPart {
  return {
    name, shape: "lathe", colour: C.scarf, pos: [3.6, 14.2, side * 0.9], size: [1.0, 5, 0.5], rot: [0, 0, 1.9],
    radial: 16, outline: true, accent: true, lathe: SCARF_TAIL,
  };
}

export const WOLFY_ACTIVE: readonly CharPart[] = [
  { name: "body", shape: "capsule", colour: C.fur, pos: [-0.5, 10.5, 0], size: [5.6, 11, 5.6], rot: [0, 0, -0.7], radial: 16, outline: true },
  { name: "hump", shape: "sphere", colour: C.furDark, pos: [1.8, 15.2, 0], size: [6.4, 5.4, FOOT.active], radial: 16, outline: true },
  leg("legLeft", 1),
  leg("legRight", -1),
  { name: "head", shape: "sphere", colour: C.fur, pos: [6.4, 16.4, 0], size: [5.4, 5, 4.8], radial: 16, outline: true },
  { name: "snout", shape: "sphere", colour: C.furDark, pos: [10, 15.6, 0], size: [5, 2.8, 2.8], radial: 16, outline: true, accent: true, frontCue: true },
  pointEar("earLeft", 1),
  pointEar("earRight", -1),
  glowEye("eyeLeft", 1),
  glowEye("eyeRight", -1),
  { name: "scarf", shape: "lathe", colour: C.scarf, pos: [4, 13.6, 0], size: [3, 1.6, 3], radial: 16, outline: true, accent: true, lathe: RING },
  scarfTail("scarfTailLeft", 1),
  scarfTail("scarfTailRight", -1),
];

function droopEar(name: string, side: 1 | -1): CharPart {
  return {
    name, shape: "lathe", colour: C.paleDark, pos: [3.6, 14, side * 3.6], size: [1.5, 4.2, 1.5],
    rot: [Math.PI - side * 0.5, 0, 0], radial: 16, outline: true, lathe: DROOP_EAR, rig: { kind: 3, pivot: [3.6, 14] },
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
export const WOLFY_FRIGHTENED: readonly CharPart[] = [
  { name: "body", shape: "sphere", colour: C.pale, pos: [0, 5, 0], size: [11, 10, FOOT.frightened], radial: 16, outline: true },
  { name: "head", shape: "sphere", colour: C.paleHead, pos: [4.4, 12.6, 0], size: [8, 7.8, 8], radial: 16, outline: true },
  { name: "snout", shape: "sphere", colour: C.paleDark, pos: [8.4, 12, 0], size: [3, 2.2, 2.6], radial: 16, outline: true, accent: true, frontCue: true },
  droopEar("earLeft", 1),
  droopEar("earRight", -1),
  bigEye("eyeLeft", 1),
  bigEye("eyeRight", -1),
];

/** Curled up asleep: low and flat, eyes closed, no glowing part. */
export const WOLFY_DEN: readonly CharPart[] = [
  { name: "body", shape: "sphere", colour: C.den, pos: [0, 3, 0], size: [11.5, 6, FOOT.den], radial: 16, outline: true },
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
