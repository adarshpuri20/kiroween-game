// Woody, the puppy: pure part lists (visual-pipeline-characters task 3.4). No Three.js import.
// Frame: y up, feet at y = 0, the model faces +x (the axis the leg, tail and ear rigs swing in), z is across the street.
// Woody never turns frightened or sleeps, so his frightened and den Forms are the active Form.
// Original design: tan capsule body, floppy ears, cyan collar. No studio dog design is copied.
import { splitLeg, type Profile } from "./part-kit";
import type { CharPart, CharSet } from "./parts";

/** Woody is not in footprint-table.ts (that table holds the four monsters). These are the frozen values from task 1.1. */
export const WOODY_HEIGHT_M = 20;
export const WOODY_FOOTPRINT_M = 7.67; // task 3.11: was 10.18867924528302 (ears tucked, head narrowed)

export const WOODY_COLOURS = {
  body: "#f2c27b",
  belly: "#d9a25c",
  collar: "#3fc1c9",
  eye: "#1a0b2e",
} as const;

const C = WOODY_COLOURS;
const LEG: CharPart["lathe"] = [[0.01, 0], [0.9, 0.12], [1, 0.5], [0.85, 1]];
const EAR: CharPart["lathe"] = [[0.01, 0], [1, 0.25], [0.8, 0.8], [0.01, 1]];
const EYE: CharPart["lathe"] = [[0.01, 0], [0.9, 0.3], [0.9, 0.7], [0.01, 1]];
const RING: CharPart["lathe"] = [[0.92, 0], [1, 0.3], [1, 0.7], [0.92, 1]];
const TAIL: CharPart["lathe"] = [[0.01, 0], [1, 0.12], [0.65, 0.7], [0.01, 1]];

const LEG_H = 6.8;
const LEG_X = 3.6;
const LEG_Z = 2.4;
/** Ear flare away from the head (radians). Sets the widest point of the model, see WOODY_FOOTPRINT_M. */
const EAR_FLARE = 0.1;
/** Ear base across the street (task 3.11: ears tucked in so the across-the-street width fits the bigger actor scale). */
const EAR_Z = 2.4;

/** A leg as thigh and shin (task 15.2). Limb slots: front-left 0, front-right 1, back-left 2, back-right 3. */
function leg(name: string, slot: 0 | 1 | 2 | 3, sx: 1 | -1, sz: 1 | -1): CharPart[] {
  return splitLeg({
    name, colour: C.belly, base: [sx * LEG_X, 0, sz * LEG_Z], size: [1.3, LEG_H, 1.3], profile: LEG as Profile, slot,
    fwdZ: false, sign: sx === sz ? 1 : -1,
  });
}

function ear(name: string, side: 1 | -1): CharPart {
  return {
    name, shape: "lathe", colour: C.body, pos: [6.0, 18.2, side * EAR_Z], size: [2.0, 6.0, 1.2],
    rot: [Math.PI - side * EAR_FLARE, 0, 0], radial: 16, outline: true, lathe: EAR,
    rig: { kind: 3, pivot: [6.0, 18.2] },
  };
}

function eye(name: string, side: 1 | -1): CharPart {
  // A small domed disc (lathe along +x): few vertices, so the dark eyes do not dominate the vertex-colour gradient.
  return {
    name, shape: "lathe", colour: C.eye, pos: [9.0, 16.9, side * 2.1], size: [0.65, 1.0, 0.65], rot: [0, 0, -Math.PI / 2],
    radial: 16, outline: false, accent: true, lathe: EYE,
  };
}

export const WOODY_ACTIVE: readonly CharPart[] = [
  { name: "body", shape: "capsule", colour: C.body, pos: [0, 9, 0], size: [5.8, 12, 5.8], rot: [0, 0, Math.PI / 2], radial: 16, outline: true },
  ...leg("legFrontLeft", 0, 1, 1),
  ...leg("legFrontRight", 1, 1, -1),
  ...leg("legBackLeft", 2, -1, 1),
  ...leg("legBackRight", 3, -1, -1),
  { name: "head", shape: "sphere", colour: C.body, pos: [6.7, 15.8, 0], size: [8.4, 8.4, 7.6], radial: 16, outline: true },
  { name: "snout", shape: "sphere", colour: C.body, pos: [10.0, 14.9, 0], size: [4.2, 3.2, 3.6], radial: 16, outline: true, accent: true, frontCue: true },
  eye("eyeLeft", 1),
  eye("eyeRight", -1),
  ear("earLeft", 1),
  ear("earRight", -1),
  { name: "collar", shape: "lathe", colour: C.collar, pos: [4.6, 10.9, 0], size: [3.6, 1.4, 3.6], radial: 16, outline: true, accent: true, lathe: RING },
  {
    name: "tail", shape: "lathe", colour: C.body, pos: [-5.2, 10.2, 0], size: [1.5, 7.5, 1.5], rot: [0, 0, 0.9],
    radial: 16, outline: true, lathe: TAIL, rig: { kind: 2, pivot: [-5.2, 0] },
  },
];

export const WOODY: CharSet = {
  active: WOODY_ACTIVE,
  frightened: WOODY_ACTIVE,
  den: WOODY_ACTIVE,
  heightM: { active: WOODY_HEIGHT_M, frightened: WOODY_HEIGHT_M, den: WOODY_HEIGHT_M },
  footprintM: { active: WOODY_FOOTPRINT_M, frightened: WOODY_FOOTPRINT_M, den: WOODY_FOOTPRINT_M },
};
