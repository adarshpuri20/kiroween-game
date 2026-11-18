// Pure sizing for actors and pickups so they read at a glance. Functions take the fitted camera pose and
// the canvas size and return numbers. No Three.js, no Math.random, no per-frame allocation in the scalar paths.
import type { CanvasSize, Extent } from "../render/layout";
import { palette } from "../render/palette";
import type { WolfyForm } from "./actors";
import type { CameraPose } from "./camera";
import { SIDEWALK_WIDTH, STREET_WIDTH } from "./streets";

export const ACTOR_TARGET_PX = 32; // gate-C screen height; 4 px above the 28 px requirement
/**
 * Common size factor for Woody and the four monsters (characters-feel-world task 3.11, Requirement 31).
 * 1.4 is the low end of the 1.4 to 1.6 range of Requirement 31.1: the largest value that fits is the one at which no
 * actor in any form hits ACTOR_FOOTPRINT_CAP_M at 1536x864 or 1920x1080 on the Gaslamp fit, after the frightened and
 * den forms were narrowed and Woody, Wolfy, Drac and Mummie slimmed a little (see footprint-table.ts). The binding
 * actors at 1536x864 are Mummie and Woody (about 27.8 m of the 28 m); tests/game/render3d/actor-size-factor.test.ts
 * checks the fit.
 */
export const ACTOR_SIZE_FACTOR = 1.4;
export const MAX_ACTOR_SCALE = 4.5 * ACTOR_SIZE_FACTOR;
/**
 * Task 3.23 second pass: every monster is scaled as if it were this tall (the old height of Drac and Franky), so a
 * monster's on-screen height is proportional to its model height: height / reference x 32 x 1.4 px. The reference
 * keeps footprint x scale at or below what it was for the 24 m monsters, and the shortest monster (Wolfy, 17.5 m)
 * stays above the gate-C 32 px. Woody still scales from his own height.
 */
export const ACTOR_REFERENCE_HEIGHT_M = 24;
export const TREAT_TARGET_PX = 7; // requirement 6
export const POWERUP_TARGET_PX = 16; // requirement 14
export const TREAT_WIDTH_M = 4.6; // bone: 3.4 m bar plus 2 x 0.6 m knobs
export const POWERUP_WIDTH_M = 4.8; // pumpkin diameter
export const MAX_PICKUP_SCALE = 5;
export const DISC_SCALE = 1.6;
/** Slab_Margin (Requirement 6.1). The slab outline reads it from here, so slab and disc cap share one source. */
export const SLAB_MARGIN_M = 20;
/** Widest ground disc (diameter): radius = margin - 6 m clearance - 1.5 m outline grid error (F2, task 15.6). */
export const DISC_MAX_M = 2 * (SLAB_MARGIN_M - 7.5);
export const DISC_RENDER_ORDER = 10;
export const PICKUP_RENDER_ORDER = 15;
export const ACTOR_RENDER_ORDER = 20; // buildings, roofs and the rest stay at 0
/** Street plus both sidewalks: a scaled model never spills wider than this. */
export const ACTOR_FOOTPRINT_CAP_M = STREET_WIDTH + 2 * SIDEWALK_WIDTH; // 28 m
export const ACTOR_MIN_PX = 28; // floor when the footprint cap does not bind
export const ACTOR_MIN_PX_CAPPED = 24; // floor at a viewport where the cap binds
export const WOODY_DISC_COLOUR = "#fff1d6";
export const FRIGHTENED_DISC_COLOUR = palette.frightenedWolfy;
export const WOLFY_DISC_COLOUR = "#ff4040";
export const DRAC_DISC_COLOUR = palette.drac;
export const MUMMIE_DISC_COLOUR = palette.mummie;
export const FRANKY_DISC_COLOUR = palette.franky;
/** Disc colour per monster slot, in MONSTER_ORDER (wolfy, drac, mummie, franky). */
export const MONSTER_DISC_COLOURS: readonly string[] = [
  WOLFY_DISC_COLOUR, DRAC_DISC_COLOUR, MUMMIE_DISC_COLOUR, FRANKY_DISC_COLOUR,
];

const RAD = Math.PI / 180;

/** Who a ground disc belongs to. Monsters other than Wolfy pass their own colour to discColour. */
export type DiscActor = "woody" | "wolfy" | "monster";

/** Disc diameter in metres: DISC_SCALE x footprint width in metres (authored width x model scale) x actor scale. */
export function discDiameter(footprintM: number, actorScale: number): number {
  return DISC_SCALE * footprintM * actorScale;
}

/**
 * Disc colour from the current form only. A frightened monster gets the frightened colour; leaving frightened
 * returns its normal colour on the next call. `ownColour` is the existing colour of a monster other than Wolfy.
 */
export function discColour(actor: DiscActor, form: WolfyForm, ownColour: string = WOLFY_DISC_COLOUR): string {
  if (actor === "woody") return WOODY_DISC_COLOUR;
  if (form === "frightened" || form === "frightenedFlash") return FRIGHTENED_DISC_COLOUR;
  return actor === "wolfy" ? WOLFY_DISC_COLOUR : ownColour;
}

/** Disc size pulse: exactly 1 under Reduce_Motion, else 1 + 0.05 sin(tick / 10). */
export function discPulse(tick: number, reduceMotion: boolean): number {
  return reduceMotion ? 1 : 1 + 0.05 * Math.sin(tick / 10);
}

const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);

// Scratch results of forwardUp (module-level so the draw path allocates nothing).
let fx = 0;
let fy = 0;
let fz = 0;
let ux = 0;
let uy = 0;
let uz = 0;

/** Camera forward and up vectors for a tilt and yaw (radians), written to module scratch values. Same maths as camera.ts. */
function forwardUp(tilt: number, yaw: number): void {
  const st = Math.sin(tilt);
  const ct = Math.cos(tilt);
  const sy = Math.sin(yaw);
  const cy = Math.cos(yaw);
  // rot(v) = (v.x cy + v.z sy, v.y, -v.x sy + v.z cy), applied to f = (0, -ct, -st) and u = (0, st, -ct).
  fx = -st * sy;
  fy = -ct;
  fz = -st * cy;
  ux = -ct * sy;
  uy = st;
  uz = -ct * cy;
}

/** Pixels per metre at `depth` metres in front of the camera, for a surface facing it. 0 for bad input. */
export function pixelsPerMetre(canvasHeight: number, fovDeg: number, depth: number): number {
  if (!(canvasHeight > 0) || !(depth > 0) || !(fovDeg > 0)) return 0;
  return canvasHeight / (2 * Math.tan((fovDeg * RAD) / 2) * depth);
}

/** Largest depth from the camera to the four ground corners of the extent. */
export function farthestDepth(pose: CameraPose, extent: Extent): number {
  forwardUp(pose.tiltDeg * RAD, pose.yawDeg * RAD);
  let far = 0;
  for (let i = 0; i < 4; i++) {
    const x = i & 1 ? extent.maxX : extent.minX;
    const z = i & 2 ? -extent.maxY : -extent.minY;
    const d = (x - pose.position.x) * fx - pose.position.y * fy + (z - pose.position.z) * fz;
    if (d > far) far = d;
  }
  return far;
}

/** Largest scale that keeps the model footprint within ACTOR_FOOTPRINT_CAP_M (never below 1). */
export function footprintCapScale(footprintWidthM: number): number {
  return footprintWidthM > 0 ? Math.max(1, ACTOR_FOOTPRINT_CAP_M / footprintWidthM) : MAX_ACTOR_SCALE;
}

/** The multiplier that makes a vertical model's projected height equal ACTOR_TARGET_PX * ACTOR_SIZE_FACTOR, before the footprint cap. */
function wantedActorScale(pose: CameraPose, canvas: CanvasSize, x: number, z: number, modelHeight: number): number {
  const t = pose.tiltDeg * RAD;
  forwardUp(t, pose.yawDeg * RAD);
  const rx = x - pose.position.x;
  const ry = -pose.position.y;
  const rz = z - pose.position.z;
  const depth = rx * fx + ry * fy + rz * fz;
  const a = rx * ux + ry * uy + rz * uz;
  if (!(depth > 1e-6) || !(modelHeight > 0) || !(canvas.height > 0)) return 1;
  const dq = (2 * ACTOR_TARGET_PX * ACTOR_SIZE_FACTOR * Math.tan((pose.fovDeg * RAD) / 2)) / canvas.height;
  const denom = Math.sin(t) + (a / depth + dq) * Math.cos(t);
  if (!(denom > 1e-6)) return MAX_ACTOR_SCALE;
  const wanted = clamp((dq * depth) / denom / modelHeight, 1, MAX_ACTOR_SCALE);
  return Number.isFinite(wanted) ? wanted : 1;
}

/**
 * Scale of a model `modelHeight` m tall and `footprintWidthM` m wide (both at scale 1) standing at
 * Scene_Space (x, z). Exact inverse of the projection for a vertical segment, capped by the footprint rule.
 */
export function actorScaleFactor(
  pose: CameraPose, canvas: CanvasSize, x: number, z: number, modelHeight: number, footprintWidthM: number,
): number {
  const wanted = wantedActorScale(pose, canvas, x, z, modelHeight);
  const cap = footprintCapScale(footprintWidthM);
  return wanted < cap ? wanted : cap;
}

/** Same as actorScaleFactor, but without the footprint cap. Tests use it to detect where the cap binds. */
export function wantedScale(pose: CameraPose, canvas: CanvasSize, x: number, z: number, modelHeight: number): number {
  return wantedActorScale(pose, canvas, x, z, modelHeight);
}

/** Scale of a pickup `widthM` wide so it measures `targetPx` at the farthest ground depth of the extent. */
export function pickupScale(pose: CameraPose, canvas: CanvasSize, extent: Extent, widthM: number, targetPx: number): number {
  if (!(widthM > 0)) return 1;
  const ppm = pixelsPerMetre(canvas.height, pose.fovDeg, farthestDepth(pose, extent));
  if (!(ppm > 0)) return 1;
  return clamp(targetPx / (widthM * ppm), 1, MAX_PICKUP_SCALE);
}
