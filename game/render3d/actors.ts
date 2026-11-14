// Pure actor logic for Woody and the monsters: facing, form, wobble, flash and screen height.
// No Three.js here. The part lists live in characters/*.ts and the heights and footprints in footprint-table.ts.
import type { GameConfig } from "../config";
import type { CanvasSize } from "../render/layout";
import { FLASH_SECONDS } from "../render/sprites";
import type { GameState } from "../sim/state";
import { projectToCanvas, type CameraPose } from "./camera";
import { HEIGHTS_M } from "./footprint-table";
import { WOODY_HEIGHT_M } from "./characters/woody";
import type { Vec3 } from "./world";

export type WolfyForm = "active" | "frightened" | "frightenedFlash" | "den";

/** Model heights in metres. Exaggerated, like the 2D sprites, so characters read at 1080p. */
export const WOODY_HEIGHT = WOODY_HEIGHT_M;
export const WOLFY_HEIGHT = HEIGHTS_M[0]!;
/** Screen size every actor must reach at the required canvas sizes (requirement 9.10). */
export const MIN_ACTOR_PX = 28;

const FLASH_PERIOD_TICKS = 10;

/** Yaw (radians) whose direction vector (cos, sin) in the Local_Plane is the heading; the previous yaw for a zero vector. */
export function nextFacing(prev: number, heading: { x: number; y: number }): number {
  const { x, y } = heading;
  if (!Number.isFinite(x) || !Number.isFinite(y) || (x === 0 && y === 0)) return prev;
  return Math.atan2(y, x);
}

/** Which form to draw for monster `index` (default Wolfy). The den form wins over the frightened forms. */
export function wolfyForm(state: GameState, config: GameConfig, _reduceMotion: boolean, index = 0): WolfyForm {
  if ((state.monsters[index]?.denWait ?? 0) > 0) return "den";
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
