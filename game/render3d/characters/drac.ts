// Drac (vampire): gaunt humanoid redesign (characters-feel-world task 1.2).
// A tall gaunt figure: narrow head, high collar rising behind the head, slim torso, two flared coat panels
// (not a bell — there is a gap between the panels), slim arms, fangs, and glowing violet eyes.
// Footprint driven by the two coat panels; combined footprint stays within FOOTPRINT_M[1].active = 9.8 m (task 3.11, was 10.5 m).
// Front is +z, feet at y = 0. Model height 30 m (HEIGHTS_M[1]; was 24 m before the task 3.23 second pass).
// No Three.js import. Pure part data.
import { FOOTPRINT_M, HEIGHTS_M } from "../footprint-table";
import { blob, darkEye, lathe, mk, splitLeg, CONE, LIMB, LIMB4, type Profile } from "./part-kit";
import type { CharPart, CharSet } from "./parts";

// Colour palette
const TORSO = "#9a50ff";      // bright violet torso (FC5: must read against asphalt)
const COLLAR = "#c08aff";     // light violet collar
const COAT = "#7a38e0";       // mid violet coat panels
const HEAD = "#f0eaf8";       // pale head sphere
const FANG = "#f8f4ff";       // near-white fangs
const EYE_VIOLET = "#cc44ff"; // violet glow eyes (signature colour; replaces default lime)

// Coat panel taper profile: narrows from base to top (creates a flared coat-panel silhouette)
const COAT_PANEL: Profile = [[1, 0], [0.9, 0.3], [0.7, 1]];
// Active coat (task 3.11): a steeper taper, so the slimmer coat keeps a tall A-shaped silhouette that stays apart
// from Franky's boxy torso (Mask_IoU limit 0.8). Same base radius, so the footprint is unchanged.
// Task 3.23 (shape language): a thin spike, narrow at the top and flaring at the hem, so the side view is a tall
// triangle against Franky's block.
const COAT_ACTIVE: Profile = [[1, 0], [0.62, 0.35], [0.3, 1]];

/** Violet glowing eye for Drac — same geometry as glowEye but in Drac's signature colour. */
function dracEye(name: string, c: readonly [number, number, number], r: readonly [number, number, number]): CharPart {
  return blob(name, EYE_VIOLET, c, r, { outline: false, bloom: true, accent: true });
}

export const DRAC_SLOT = 1;
const H = HEIGHTS_M[DRAC_SLOT]!;

// Task 15.4 (design G.3, G.5, proposals for Forest at the G gate): Drac steps. The coat hem is lifted to HEM_Y and two
// short two-bone legs with boots hang under it (thigh and shin of HEM_Y / 2 each). The coat panels keep their width
// and flare profile, stay one-bone limbs (slots 2 and 3, not contacts) about the waist and swing with the step.
// Task 15.9: 6 (was 4). Below a 4 m hem the legs were 8 m of a 60 m figure and read as tiny stubs in the gait viewer.
export const HEM_Y = 6;
const FRIGHT_HEM_Y = 2.6;
const WAIST_Y = 12;
const FRIGHT_WAIST_Y = 6;
const LEG_C = "#3a2470";
const BOOT_C = "#1c1030";
const HIP_Z = -0.3;

/** A boot: a lathe lying along +z whose heel is behind the ankle and whose toe is ahead, with its sole on y = 0. */
function boot(name: string, x: number, slot: 0 | 1, hipY: number, r: number, len: number): CharPart {
  return lathe(name, BOOT_C, [x, r, HIP_Z - len * 0.36], [r, len, r], LIMB, {
    rot: [Math.PI / 2, 0, 0], outline: true,
    rig: { kind: 0, pivot: [HIP_Z, hipY], limb: { slot, segment: 2, knee: [HIP_Z, hipY / 2], ankle: [HIP_Z, 0], lat: x } },
  });
}

/** Two legs (left, then right: limb slots 0 and 1): a thigh and a shin split at the knee, and a boot on each. */
function legs(x: number, hipY: number, r: number, bootR: number, bootLen: number): CharPart[] {
  const one = (side: -1 | 1, slot: 0 | 1): CharPart[] => [
    ...splitLeg({
      name: `leg${side === 1 ? "Right" : "Left"}`, colour: LEG_C, base: [side * x, 0, HIP_Z], size: [r, hipY, r], profile: LIMB4,
      slot, fwdZ: true, sign: 0,
    }),
    boot(`boot${side === 1 ? "Right" : "Left"}`, side * x, slot, hipY, bootR, bootLen),
  ];
  return [...one(-1, 0), ...one(1, 1)];
}

/** A coat panel, a one-bone limb about the waist (slot 2 left, 3 right): it swings with the step, it is not a contact. */
function panel(name: string, colour: string, x: number, z: number, baseY: number, size: readonly [number, number, number], profile: Profile, waistY: number): CharPart {
  const slot = x < 0 ? 2 : 3;
  return lathe(name, colour, [x, baseY, z], size, profile, {
    radial: 16, outline: true,
    rig: { kind: 0, pivot: [z, waistY], limb: { slot, segment: 0, knee: [z, waistY], ankle: [z, waistY], lat: x } },
  });
}

// Active form: gaunt humanoid vampire
// Task 3.23 second pass (Forest 2026-11-17 21:54): Drac is the tallest and thinnest monster, 30 m (was 24 m). The body
// is stretched upward (coat 19 m, torso 13 m, collar tips at 30 m) while the head stays small and narrow on top, and
// the coat hem keeps its 9.6 m flare.
const ACTIVE: CharPart[] = [
  // Coat panels — left and right, with intentional gap between them (not a bell)
  // Task 15.4: the hem is lifted to HEM_Y (panel height 19 - 4, same width and flare profile), legs and boots below.
  panel("coatLeft", COAT, -1.65, -0.5, HEM_Y, [3.1, 19 - HEM_Y, 2.6], COAT_ACTIVE, WAIST_Y),
  panel("coatRight", COAT, 1.65, -0.5, HEM_Y, [3.1, 19 - HEM_Y, 2.6], COAT_ACTIVE, WAIST_Y),
  ...legs(1.65, HEM_Y, 0.8, 0.7, 2.2),
  // Torso: slim violet capsule, shallow front to back
  mk("body", "capsule", TORSO, [0, 15.5, 0], [3.6, 13, 2.6], { radial: 16, outline: true }),
  // Arms: slim limb lathe parts hanging from the shoulders
  lathe("armLeft", TORSO, [-3.4, 21, 0], [1.1, 9, 1.1], LIMB, { rot: [Math.PI - 0.2, 0, 0], outline: true, frontCue: true }),
  lathe("armRight", TORSO, [3.4, 21, 0], [1.1, 9, 1.1], LIMB, { rot: [Math.PI - 0.2, 0, 0], outline: true, frontCue: true }),
  // High collar: two CONE lathe parts rising above the shoulder line to frame the head; their tips are the top
  lathe("collarLeft", COLLAR, [-2.3, 22.8, -1.0], [1.3, 7.6, 1.3], CONE, { rot: [-0.3, 0.4, 0], outline: true, accent: true }),
  lathe("collarRight", COLLAR, [2.3, 22.8, -1.0], [1.3, 7.6, 1.3], CONE, { rot: [-0.3, -0.4, 0], outline: true, accent: true }),
  // Head: narrow pale sphere
  mk("face", "sphere", HEAD, [0, 25, 0.6], [4.4, 5.2, 3.2], { radial: 16, outline: true, accent: true, frontCue: true }),
  // Fangs: two tiny cone tips below the lips
  lathe("fangLeft", FANG, [-0.35, 23.6, 1.7], [0.22, 0.8, 0.22], CONE, { rot: [Math.PI, 0, 0], outline: false }),
  lathe("fangRight", FANG, [0.35, 23.6, 1.7], [0.22, 0.8, 0.22], CONE, { rot: [Math.PI, 0, 0], outline: false }),
  // Glowing violet eyes (Drac's signature colour, not lime)
  dracEye("eyeLeft", [-0.6, 25.0, 1.8], [0.22, 0.24, 0.18]),
  dracEye("eyeRight", [0.6, 25.0, 1.8], [0.22, 0.24, 0.18]),
];

// Frightened form: collar folds in, coat panels narrow, pale face, dark eyes
const RF = FOOTPRINT_M[DRAC_SLOT]!.frightened / 2;
const FRIGHTENED = [
  panel("coatLeft", "#7a60d0", -1.07, -0.3, FRIGHT_HEM_Y, [RF * 0.6, 11 - FRIGHT_HEM_Y, RF * 0.5], COAT_PANEL, FRIGHT_WAIST_Y),
  panel("coatRight", "#7a60d0", 1.07, -0.3, FRIGHT_HEM_Y, [RF * 0.6, 11 - FRIGHT_HEM_Y, RF * 0.5], COAT_PANEL, FRIGHT_WAIST_Y),
  // Stub legs under the lifted hem (the frightened gait row has L = 2.6).
  ...legs(1.07, FRIGHT_HEM_Y, 0.6, 0.5, 1.6),
  mk("body", "capsule", "#d8cdee", [0, 11, 0], [3.2, 8, 3.2], { radial: 16, outline: true }),
  // Collar folded down — smaller, less upright
  lathe("collarLeft", "#3a1890", [-1.6, 16.5, -0.6], [0.9, 3.0, 0.9], CONE, { rot: [-0.1, 0.2, 0], outline: true, accent: true }),
  lathe("collarRight", "#3a1890", [1.6, 16.5, -0.6], [0.9, 3.0, 0.9], CONE, { rot: [-0.1, -0.2, 0], outline: true, accent: true }),
  mk("face", "sphere", "#ffffff", [0, 19.2, 0.5], [4.0, 3.6, 2.8], { radial: 16, outline: true, accent: true, frontCue: true }),
  darkEye("eyeLeft", [-0.7, 19.5, 1.8], [0.5, 0.56, 0.32]),
  darkEye("eyeRight", [0.7, 19.5, 1.8], [0.5, 0.56, 0.32]),
];

// Den form: coat panels pulled tight, very low crouched profile
const RD = FOOTPRINT_M[DRAC_SLOT]!.den / 2;
const DEN = [
  lathe("coatLeft", "#7a48d8", [-0.9, 0, 0], [RD * 0.7, 4, RD * 0.5], COAT_PANEL, { radial: 16, outline: true }),
  lathe("coatRight", "#7a48d8", [0.9, 0, 0], [RD * 0.7, 4, RD * 0.5], COAT_PANEL, { radial: 16, outline: true }),
  mk("body", "capsule", "#9a58f0", [0, 3.0, 0], [2.8, 4, 2.8], { radial: 16, outline: true }),
  mk("face", "sphere", "#ffffff", [0, 4.2, 1.0], [1.8, 1.6, 1.4], { radial: 16, outline: true, accent: true, frontCue: true }),
];

export const DRAC_SET: CharSet = {
  active: ACTIVE,
  frightened: FRIGHTENED,
  den: DEN,
  heightM: { active: H, frightened: 21, den: 5 },
  footprintM: { ...FOOTPRINT_M[DRAC_SLOT]! },
};
