// Drac (vampire): original folklore design. A tall violet bell-shaped lathe cape with a soft rounded hood,
// a pale round face under it, two small fangs and a red-violet lining. No stand-up collar, no widow's-peak
// hairline, no wavy hem (the cape ends in a plain round edge). Authored to footprint-table.ts (slot 1).
// Front is +z, feet on y = 0. Frightened and den Forms are pale (the material tints them) with no glowing parts.
import { FOOTPRINT_M, HEIGHTS_M } from "../footprint-table";
import { blob, darkEye, glowEye, lathe, mk, CONE, type Profile } from "./part-kit";
import type { CharSet } from "./parts";

/**
 * The bell above the flare: a deeper violet than the old #a35cff (HSV saturation 0.64). Hue 280 degrees, HSV and HSL
 * saturation 0.70, relative luminance 0.240 (the old bell was 0.227), so it is more saturated without going darker.
 */
export const DRAC_BELL_COLOUR = "#c34cff";
const VIOLET = DRAC_BELL_COLOUR;
const FLARE = "#b585ff"; // the flared cape base: lighter than the old dark hem so the wide base still reads on the street
const FACE = "#efe7f5";
const LINING = "#d94f7a";
const FANG = "#f8f4ff";
const PALE = "#f1edf9";
const PALE_2 = "#e2daf2";

export const DRAC_SLOT = 1;
const R = FOOTPRINT_M[DRAC_SLOT]!.active / 2;
/** The bell radius grows by this factor (task 15.1). The bell was 2.39 m in radius. */
export const DRAC_BELL_RADIUS_SCALE = 1.4;
/** Radius of the cape above the flare. */
const R_BELL = 2.39 * DRAC_BELL_RADIUS_SCALE;
/** The bell starts at this fraction of R_BELL, so the flare top is (0.828 R_BELL) / R of the flare radius. */
const JOIN = 0.828;

/**
 * The cape flares out at the base to the footprint over its lowest 5.5 m (radius R), then the bell continues
 * from the same radius (JOIN * R_BELL) so the two lathes join without a step.
 */
const EDGE: Profile = [[1, 0], [0.84, 0.25], [0.68, 0.6], [(JOIN * R_BELL) / R, 1]];
const BELL_UP: Profile = [[0.828, 0], [0.74, 0.1], [0.561, 0.5], [0.418, 0.845], [0.318, 1]];
const HOOD: Profile = [[0.78, 0], [1, 0.22], [0.92, 0.52], [0.62, 0.8], [0.28, 0.95], [0.02, 1]];
const BELL_FULL: Profile = [[1, 0], [0.94, 0.12], [0.76, 0.4], [0.56, 0.7], [0.42, 0.9], [0.32, 1]];

const ACTIVE = [
  lathe("capeEdge", FLARE, [0, 0, 0], [R, 5.5, R], EDGE, { radial: 20 }),
  // A pointed hood tail trailing behind the head: the front keeps the face, the back does not, so the side
  // silhouette is not a mirror image now that the cape base is wide.
  lathe("hoodTail", VIOLET, [0, 19.6, -1.3], [1.3, 3.0, 1.3], CONE, { rot: [-1.2, 0, 0] }),
  lathe("body", VIOLET, [0, 5.5, 0], [R_BELL, 10, R_BELL], BELL_UP, { radial: 20 }),
  lathe("hood", VIOLET, [0, 14.6, 0], [1.9, 9.4, 1.9], HOOD, { radial: 20 }),
  blob("lining", LINING, [0, 19, 0.7], [1.6, 2.0, 1.3]),
  mk("face", "sphere", FACE, [0, 19, 0.95], [2.7, 3.0, 2.2], { radial: 16, accent: true, frontCue: true }),
  lathe("fangLeft", FANG, [-0.35, 18.2, 1.65], [0.22, 0.8, 0.22], CONE, { rot: [Math.PI, 0, 0], outline: false }),
  lathe("fangRight", FANG, [0.35, 18.2, 1.65], [0.22, 0.8, 0.22], CONE, { rot: [Math.PI, 0, 0], outline: false }),
  glowEye("eyeLeft", [-0.6, 19.5, 1.9], [0.22, 0.24, 0.18]),
  glowEye("eyeRight", [0.6, 19.5, 1.9], [0.22, 0.24, 0.18]),
];

const RF = FOOTPRINT_M[DRAC_SLOT]!.frightened / 2;
const FRIGHTENED = [
  lathe("body", "#d8cdee", [0, 0, 0], [RF, 10, RF], BELL_FULL, { radial: 20 }),
  mk("hood", "sphere", PALE_2, [0, 16.2, -0.2], [4.4, 3.6, 4.4], { radial: 16 }),
  lathe("hoodDroop", PALE_2, [0, 16, -1.2], [1.0, 1.3, 1.0], CONE, { rot: [-2.0, 0, 0] }),
  mk("face", "sphere", "#ffffff", [0, 13.6, 0.9], [3.4, 3.6, 2.8], { radial: 16, accent: true, frontCue: true }),
  darkEye("eyeLeft", [-0.9, 13.9, 2.15], [0.55, 0.6, 0.35]),
  darkEye("eyeRight", [0.9, 13.9, 2.15], [0.55, 0.6, 0.35]),
];

const RD = FOOTPRINT_M[DRAC_SLOT]!.den / 2;
const DEN = [
  lathe("body", PALE, [0, 0, 0], [RD, 3.6, RD], BELL_FULL, { radial: 20 }),
  mk("hoodFold", "sphere", PALE_2, [0, 3.8, -0.2], [3.4, 2.4, 3.4], { radial: 16 }),
  mk("face", "sphere", "#ffffff", [0, 2.8, 2.0], [2.2, 1.8, 1.6], { radial: 16, accent: true, frontCue: true }),
];

const H = HEIGHTS_M[DRAC_SLOT]!;
export const DRAC_SET: CharSet = {
  active: ACTIVE,
  frightened: FRIGHTENED,
  den: DEN,
  heightM: { active: H, frightened: 18, den: 5 },
  footprintM: { ...FOOTPRINT_M[DRAC_SLOT]! },
};
