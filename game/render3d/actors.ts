// Pure actor logic for Woody and Wolfy: facing, form, wobble, flash, screen height and the
// primitive part lists. No Three.js here; scene.ts turns these descriptions into meshes.
// All designs are original and built from primitives (no external model, texture or image file).
import type { GameConfig } from "../config";
import type { CanvasSize } from "../render/layout";
import { FLASH_SECONDS } from "../render/sprites";
import type { GameState } from "../sim/state";
import { projectToCanvas, type CameraPose } from "./camera";
import type { Vec3 } from "./world";

export type WolfyForm = "active" | "frightened" | "frightenedFlash" | "den";

/**
 * Authored-unit footprint width of a form: the body part's z size, which lies across the street because models
 * face along the corridor (+x). Multiply by the model scale for metres. (Forest, 2026-11-14: measure across the street.)
 */
export function footprintDiameter(form: WolfyForm | "woody"): number {
  const parts = form === "woody" ? WOODY_PARTS : wolfyParts(form);
  const body = parts.find((p) => p.name === "body");
  return body ? body.size[2] : 0;
}

/** Model heights in metres. Exaggerated, like the 2D sprites, so characters read at 1080p. */
export const WOODY_HEIGHT = 20;
export const WOLFY_HEIGHT = 22;
/** Screen size every actor must reach at the required canvas sizes (requirement 9.10). */
export const MIN_ACTOR_PX = 28;

const FLASH_PERIOD_TICKS = 10;

/** Yaw (radians) whose direction vector (cos, sin) in the Local_Plane is the heading; the previous yaw for a zero vector. */
export function nextFacing(prev: number, heading: { x: number; y: number }): number {
  const { x, y } = heading;
  if (!Number.isFinite(x) || !Number.isFinite(y) || (x === 0 && y === 0)) return prev;
  return Math.atan2(y, x);
}

/** Which of Wolfy's forms to draw. The den form wins over the frightened forms. */
export function wolfyForm(state: GameState, config: GameConfig, _reduceMotion: boolean): WolfyForm {
  if (state.timers.denWait > 0) return "den";
  const left = state.timers.frightened;
  if (left > 0) return left <= FLASH_SECONDS * config.tickRate ? "frightenedFlash" : "frightened";
  return "active";
}

/** Frightened silhouette wobble amount (about 0.08 either way). Exactly 0 when Reduce_Motion is on. */
export function wobble(tick: number, reduceMotion: boolean): number {
  return reduceMotion ? 0 : 0.08 * Math.sin(tick / 3);
}

/** True during the lit phase of the final-seconds flash. Always false when Reduce_Motion is on. */
export function flashOn(remainingTicks: number, tickRate: number, tick: number, reduceMotion: boolean): boolean {
  if (reduceMotion) return false;
  if (remainingTicks <= 0 || remainingTicks > FLASH_SECONDS * tickRate) return false;
  return Math.floor(tick / FLASH_PERIOD_TICKS) % 2 === 0;
}

export type WolfyMaterial = "normal" | "pale" | "paleFlash" | "paleBright" | "sleepy";

/** Material for a Wolfy form. With Reduce_Motion on, the final-seconds form is a steady brighter tint. */
export function wolfyMaterial(form: WolfyForm, flashLit: boolean, reduceMotion: boolean): WolfyMaterial {
  if (form === "den") return "sleepy";
  if (form === "active") return "normal";
  if (form === "frightened") return "pale";
  if (reduceMotion) return "paleBright";
  return flashLit ? "paleFlash" : "pale";
}

/** Height in CSS pixels of a model of `modelHeight` metres standing at `at` (Scene_Space). 0 when behind the camera. */
export function actorScreenHeightPx(pose: CameraPose, canvas: CanvasSize, at: Vec3, modelHeight: number): number {
  const base = projectToCanvas(pose, canvas, at);
  const top = projectToCanvas(pose, canvas, { x: at.x, y: at.y + modelHeight, z: at.z });
  if (!base || !top) return 0;
  return Math.abs(base.y - top.y);
}

// ---- Primitive part lists (pure descriptions, Scene_Space metres, model faces +x, origin on the ground) ----

export type PartShape = "box" | "sphere" | "cone" | "cylinder";
export type PartMaterial = "fur" | "furDark" | "ear" | "nose" | "eye" | "body" | "bodyDark" | "fang" | "glowEye";
export type Part = {
  name: string;
  shape: PartShape;
  material: PartMaterial;
  /** Centre. */
  pos: readonly [number, number, number];
  /** Full size along x, y, z (a sphere uses its x as the diameter scaled by y and z for an ellipsoid). */
  size: readonly [number, number, number];
  /** Rotation about z in radians (tilts ears, tail). */
  rotZ?: number;
};

export const WOODY_PARTS: readonly Part[] = [
  { name: "body", shape: "box", material: "fur", pos: [0, 4.2, 0], size: [8, 5.2, 5.4] },
  { name: "head", shape: "sphere", material: "fur", pos: [4.4, 7.8, 0], size: [6, 5.6, 5.8] },
  { name: "snout", shape: "box", material: "furDark", pos: [7.4, 7.0, 0], size: [2.6, 2, 2.6] },
  { name: "nose", shape: "sphere", material: "nose", pos: [8.8, 7.5, 0], size: [1.1, 1.1, 1.1] },
  { name: "eyeLeft", shape: "sphere", material: "eye", pos: [6.4, 8.9, 1.6], size: [0.9, 0.9, 0.9] },
  { name: "eyeRight", shape: "sphere", material: "eye", pos: [6.4, 8.9, -1.6], size: [0.9, 0.9, 0.9] },
  { name: "earLeft", shape: "box", material: "ear", pos: [3.6, 8.2, 3.4], size: [1.6, 4.2, 1.2], rotZ: 0.35 },
  { name: "earRight", shape: "box", material: "ear", pos: [3.6, 8.2, -3.4], size: [1.6, 4.2, 1.2], rotZ: 0.35 },
  { name: "tail", shape: "box", material: "fur", pos: [-4.8, 6.4, 0], size: [3.6, 1.1, 1.1], rotZ: 0.7 },
  { name: "legFrontLeft", shape: "box", material: "furDark", pos: [2.6, 0.9, 1.9], size: [1.6, 1.8, 1.6] },
  { name: "legFrontRight", shape: "box", material: "furDark", pos: [2.6, 0.9, -1.9], size: [1.6, 1.8, 1.6] },
  { name: "legBackLeft", shape: "box", material: "furDark", pos: [-2.6, 0.9, 1.9], size: [1.6, 1.8, 1.6] },
  { name: "legBackRight", shape: "box", material: "furDark", pos: [-2.6, 0.9, -1.9], size: [1.6, 1.8, 1.6] },
];

const WOLFY_EYES: readonly Part[] = [
  { name: "eyeLeft", shape: "sphere", material: "glowEye", pos: [7.2, 11.6, 1.5], size: [1.3, 1.3, 1.3] },
  { name: "eyeRight", shape: "sphere", material: "glowEye", pos: [7.2, 11.6, -1.5], size: [1.3, 1.3, 1.3] },
];

/** Active Wolfy: hunched, tall, forward-leaning head, two pointed ears, lime glowing eyes. */
export const WOLFY_ACTIVE_PARTS: readonly Part[] = [
  { name: "body", shape: "box", material: "body", pos: [-1, 7, 0], size: [7, 9, 6.4], rotZ: -0.25 },
  { name: "hump", shape: "sphere", material: "bodyDark", pos: [-3, 11.5, 0], size: [6, 5, 6] },
  { name: "head", shape: "box", material: "body", pos: [5, 11, 0], size: [5.4, 4.6, 5] },
  { name: "snout", shape: "box", material: "bodyDark", pos: [8.4, 10.2, 0], size: [3, 2.2, 2.8] },
  { name: "earLeft", shape: "cone", material: "bodyDark", pos: [4.2, 14.2, 1.8], size: [1.8, 3.4, 1.8] },
  { name: "earRight", shape: "cone", material: "bodyDark", pos: [4.2, 14.2, -1.8], size: [1.8, 3.4, 1.8] },
  { name: "legLeft", shape: "box", material: "bodyDark", pos: [0, 1.6, 2], size: [2.4, 3.2, 2.2] },
  { name: "legRight", shape: "box", material: "bodyDark", pos: [0, 1.6, -2], size: [2.4, 3.2, 2.2] },
  ...WOLFY_EYES,
];

/** Frightened Wolfy: squashed, wide, drooping ears. A shape cue, not only a colour change. */
export const WOLFY_FRIGHTENED_PARTS: readonly Part[] = [
  { name: "body", shape: "sphere", material: "body", pos: [0, 4.4, 0], size: [10, 8.8, 10] },
  { name: "head", shape: "sphere", material: "body", pos: [3.6, 9, 0], size: [6.4, 5.4, 6.4] },
  { name: "earLeft", shape: "cone", material: "bodyDark", pos: [2.8, 9, 4.2], size: [1.8, 3.4, 1.8], rotZ: 1.9 },
  { name: "earRight", shape: "cone", material: "bodyDark", pos: [2.8, 9, -4.2], size: [1.8, 3.4, 1.8], rotZ: 1.9 },
  { name: "eyeLeft", shape: "sphere", material: "eye", pos: [6.1, 9.6, 1.6], size: [1.6, 1.6, 1.6] },
  { name: "eyeRight", shape: "sphere", material: "eye", pos: [6.1, 9.6, -1.6], size: [1.6, 1.6, 1.6] },
];

/** Den Wolfy: curled up asleep, low and flat, eyes closed (no glow). */
export const WOLFY_DEN_PARTS: readonly Part[] = [
  { name: "body", shape: "sphere", material: "body", pos: [0, 2.2, 0], size: [11, 4.4, 9] },
  { name: "head", shape: "sphere", material: "bodyDark", pos: [4.4, 2, 2.4], size: [4, 3.2, 3.6] },
  { name: "earLeft", shape: "cone", material: "bodyDark", pos: [3.6, 4, 3.6], size: [1.4, 2, 1.4] },
  { name: "earRight", shape: "cone", material: "bodyDark", pos: [3.6, 4, 1.2], size: [1.4, 2, 1.4] },
];

export function wolfyParts(form: WolfyForm): readonly Part[] {
  if (form === "den") return WOLFY_DEN_PARTS;
  if (form === "active") return WOLFY_ACTIVE_PARTS;
  return WOLFY_FRIGHTENED_PARTS;
}

/** Width, height, depth of the box that holds all parts: the silhouette size of a form. */
export function partsBounds(parts: readonly Part[]): { width: number; height: number; depth: number } {
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const p of parts) {
    const [x, y, z] = p.pos;
    const [sx, sy, sz] = p.size;
    minX = Math.min(minX, x - sx / 2); maxX = Math.max(maxX, x + sx / 2);
    minY = Math.min(minY, y - sy / 2); maxY = Math.max(maxY, y + sy / 2);
    minZ = Math.min(minZ, z - sz / 2); maxZ = Math.max(maxZ, z + sz / 2);
  }
  return { width: maxX - minX, height: maxY - minY, depth: maxZ - minZ };
}
