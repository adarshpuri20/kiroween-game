// Drac (vampire): gaunt humanoid redesign (characters-feel-world task 1.2).
// A tall gaunt figure: narrow head, high collar rising behind the head, slim torso, two flared coat panels
// (not a bell — there is a gap between the panels), slim arms, fangs, and glowing violet eyes.
// Footprint driven by the two coat panels; combined footprint stays within FOOTPRINT_M[1].active = 10.5 m.
// Front is +z, feet at y = 0. Model height 24 m (HEIGHTS_M[1]).
// No Three.js import. Pure part data.
import { FOOTPRINT_M, HEIGHTS_M } from "../footprint-table";
import { blob, darkEye, lathe, mk, CONE, LIMB, type Profile } from "./part-kit";
import type { CharPart, CharSet } from "./parts";

// Colour palette
const TORSO = "#3a1060";      // very dark violet torso
const COLLAR = "#5020a0";     // deep violet collar
const COAT = "#1a0040";       // near-black violet coat panels
const HEAD = "#f0eaf8";       // pale head sphere
const PEAK = "#1a0929";       // dark widow's peak blob
const FANG = "#f8f4ff";       // near-white fangs
const EYE_VIOLET = "#cc44ff"; // violet glow eyes (signature colour; replaces default lime)

// Coat panel taper profile: narrows from base to top (creates a flared coat-panel silhouette)
const COAT_PANEL: Profile = [[1, 0], [0.9, 0.3], [0.7, 1]];

/** Violet glowing eye for Drac — same geometry as glowEye but in Drac's signature colour. */
function dracEye(name: string, c: readonly [number, number, number], r: readonly [number, number, number]): CharPart {
  return blob(name, EYE_VIOLET, c, r, { outline: false, bloom: true, accent: true });
}

export const DRAC_SLOT = 1;
const H = HEIGHTS_M[DRAC_SLOT]!;

// Active form: gaunt humanoid vampire
const ACTIVE: CharPart[] = [
  // Coat panels — left and right, with intentional gap between them (not a bell)
  lathe("coatLeft", COAT, [-2.0, 5.0, -0.5], [3.5, 10, 2.0], COAT_PANEL, { radial: 16, outline: true }),
  lathe("coatRight", COAT, [2.0, 5.0, -0.5], [3.5, 10, 2.0], COAT_PANEL, { radial: 16, outline: true }),
  // Torso: slim dark violet capsule
  mk("body", "capsule", TORSO, [0, 12, 0], [4.0, 10, 4.0], { radial: 16, outline: true }),
  // Arms: slim limb lathe parts extending outward and forward
  lathe("armLeft", TORSO, [-5.0, 16, 0], [1.2, 7, 1.2], LIMB, { rot: [Math.PI - 0.5, 0, 0], outline: true, frontCue: true }),
  lathe("armRight", TORSO, [5.0, 16, 0], [1.2, 7, 1.2], LIMB, { rot: [Math.PI - 0.5, 0, 0], outline: true, frontCue: true }),
  // High collar: two CONE lathe parts rising above the shoulder line to frame the head
  lathe("collarLeft", COLLAR, [-2.5, 18.5, -1.0], [1.4, 5.5, 1.4], CONE, { rot: [-0.3, 0.4, 0], outline: true, accent: true }),
  lathe("collarRight", COLLAR, [2.5, 18.5, -1.0], [1.4, 5.5, 1.4], CONE, { rot: [-0.3, -0.4, 0], outline: true, accent: true }),
  // Head: narrow pale sphere
  mk("face", "sphere", HEAD, [0, 20, 0], [3.5, 4.2, 3.0], { radial: 16, outline: true, accent: true, frontCue: true }),
  // Widow's peak: dark blob above the forehead
  blob("widowPeak", PEAK, [0, 22.0, -0.5], [1.8, 1.4, 1.0], { outline: false, accent: true }),
  // Fangs: two tiny cone tips below the lips
  lathe("fangLeft", FANG, [-0.35, 18.8, 1.8], [0.22, 0.8, 0.22], CONE, { rot: [Math.PI, 0, 0], outline: false }),
  lathe("fangRight", FANG, [0.35, 18.8, 1.8], [0.22, 0.8, 0.22], CONE, { rot: [Math.PI, 0, 0], outline: false }),
  // Glowing violet eyes (Drac's signature colour, not lime)
  dracEye("eyeLeft", [-0.6, 20.0, 1.9], [0.22, 0.24, 0.18]),
  dracEye("eyeRight", [0.6, 20.0, 1.9], [0.22, 0.24, 0.18]),
];

// Frightened form: collar folds in, coat panels narrow, pale face, dark eyes
const RF = FOOTPRINT_M[DRAC_SLOT]!.frightened / 2;
const FRIGHTENED = [
  lathe("coatLeft", "#2a1555", [-1.0, 3.0, -0.3], [RF * 0.6, 8, RF * 0.5], COAT_PANEL, { radial: 16, outline: true }),
  lathe("coatRight", "#2a1555", [1.0, 3.0, -0.3], [RF * 0.6, 8, RF * 0.5], COAT_PANEL, { radial: 16, outline: true }),
  mk("body", "capsule", "#d8cdee", [0, 11, 0], [3.2, 8, 3.2], { radial: 16, outline: true }),
  // Collar folded down — smaller, less upright
  lathe("collarLeft", "#3a1890", [-1.6, 16.5, -0.6], [0.9, 3.0, 0.9], CONE, { rot: [-0.1, 0.2, 0], outline: true, accent: true }),
  lathe("collarRight", "#3a1890", [1.6, 16.5, -0.6], [0.9, 3.0, 0.9], CONE, { rot: [-0.1, -0.2, 0], outline: true, accent: true }),
  mk("face", "sphere", "#ffffff", [0, 18, 0.5], [3.0, 3.6, 2.6], { radial: 16, outline: true, accent: true, frontCue: true }),
  darkEye("eyeLeft", [-0.7, 18.3, 1.8], [0.5, 0.56, 0.32]),
  darkEye("eyeRight", [0.7, 18.3, 1.8], [0.5, 0.56, 0.32]),
];

// Den form: coat panels pulled tight, very low crouched profile
const RD = FOOTPRINT_M[DRAC_SLOT]!.den / 2;
const DEN = [
  lathe("coatLeft", "#15002e", [-1.0, 1.0, 0], [RD * 0.7, 4, RD * 0.5], COAT_PANEL, { radial: 16, outline: true }),
  lathe("coatRight", "#15002e", [1.0, 1.0, 0], [RD * 0.7, 4, RD * 0.5], COAT_PANEL, { radial: 16, outline: true }),
  mk("body", "capsule", "#2a0845", [0, 3.0, 0], [2.8, 4, 2.8], { radial: 16, outline: true }),
  mk("face", "sphere", "#ffffff", [0, 4.2, 1.0], [1.8, 1.6, 1.4], { radial: 16, outline: true, accent: true, frontCue: true }),
];

export const DRAC_SET: CharSet = {
  active: ACTIVE,
  frightened: FRIGHTENED,
  den: DEN,
  heightM: { active: H, frightened: 21, den: 5 },
  footprintM: { ...FOOTPRINT_M[DRAC_SLOT]! },
};
