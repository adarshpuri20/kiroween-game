// Drac (vampire): gaunt humanoid redesign (characters-feel-world task 1.2).
// A tall gaunt figure: narrow head, high collar rising behind the head, slim torso, two flared coat panels
// (not a bell — there is a gap between the panels), slim arms, fangs, and glowing violet eyes.
// Footprint driven by the two coat panels; combined footprint stays within FOOTPRINT_M[1].active = 9.8 m (task 3.11, was 10.5 m).
// Front is +z, feet at y = 0. Model height 30 m (HEIGHTS_M[1]; was 24 m before the task 3.23 second pass).
// No Three.js import. Pure part data.
import { FOOTPRINT_M, HEIGHTS_M } from "../footprint-table";
import { blob, darkEye, lathe, mk, CONE, LIMB, type Profile } from "./part-kit";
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

// Active form: gaunt humanoid vampire
// Task 3.23 second pass (Forest 2026-11-17 21:54): Drac is the tallest and thinnest monster, 30 m (was 24 m). The body
// is stretched upward (coat 19 m, torso 13 m, collar tips at 30 m) while the head stays small and narrow on top, and
// the coat hem keeps its 9.6 m flare.
const ACTIVE: CharPart[] = [
  // Coat panels — left and right, with intentional gap between them (not a bell)
  lathe("coatLeft", COAT, [-1.65, 0, -0.5], [3.1, 19, 2.6], COAT_ACTIVE, { radial: 16, outline: true }),
  lathe("coatRight", COAT, [1.65, 0, -0.5], [3.1, 19, 2.6], COAT_ACTIVE, { radial: 16, outline: true }),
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
  lathe("coatLeft", "#7a60d0", [-1.07, 0, -0.3], [RF * 0.6, 11, RF * 0.5], COAT_PANEL, { radial: 16, outline: true }),
  lathe("coatRight", "#7a60d0", [1.07, 0, -0.3], [RF * 0.6, 11, RF * 0.5], COAT_PANEL, { radial: 16, outline: true }),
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
