// Bubble anchors for Renderer_3D (pure): the point above each monster's head, in canvas CSS pixels.
// Uses the same interpolated position and the same actor scale as `updateScene`, so the anchor
// follows the drawn model. Reads the states, never writes them.
import type { MazeIndex } from "../../planner/maze-index";
import type { GameConfig } from "../config";
import { interpolatedXY } from "../render/interpolate";
import type { CanvasSize, Rect } from "../render/layout";
import { WOODY_FOOTPRINT_M } from "./characters/woody";
import { WOODY_HEIGHT } from "./actors";
import type { GameState } from "../sim/state";
import { projectToCanvas, type CameraPose } from "./camera";
import { introProgress } from "./intro";
import { MONSTER_HEIGHTS, monsterFootprint, monsterForm } from "./monster-rigs";
import { ACTOR_REFERENCE_HEIGHT_M, actorScaleFactor } from "./readability";
import { toScene } from "./world";

export type CanvasAnchor = { x: number; y: number };

/** True when the point lies inside the canvas rectangle. */
export function insideCanvas(p: CanvasAnchor, canvas: CanvasSize): boolean {
  return p.x >= 0 && p.x <= canvas.width && p.y >= 0 && p.y <= canvas.height;
}

/**
 * Woody's projected screen rectangle in canvas CSS pixels (foot to head, as wide as it is tall), or null when it
 * is behind the camera, off the canvas, or the opening camera move runs. Used to keep face cards clear of him.
 */
export function woodyRect3d(
  index: MazeIndex,
  pose: CameraPose,
  canvas: CanvasSize,
  config: GameConfig,
  prev: GameState,
  state: GameState,
  alpha: number,
  reduceMotion: boolean,
): Rect | null {
  const progress = state.resetEpoch > 0 ? 1 : introProgress(state.tick, config.tickRate, reduceMotion);
  if (progress < 1) return null;
  const xy = interpolatedXY(index, prev, state, "woody", alpha);
  const at = toScene(xy.x, xy.y, 0);
  const factor = actorScaleFactor(pose, canvas, at.x, at.z, WOODY_HEIGHT, WOODY_FOOTPRINT_M);
  const foot = projectToCanvas(pose, canvas, { x: at.x, y: 0, z: at.z });
  const head = projectToCanvas(pose, canvas, { x: at.x, y: WOODY_HEIGHT * factor, z: at.z });
  if (foot === null || head === null) return null;
  const height = Math.abs(foot.y - head.y);
  const top = Math.min(foot.y, head.y);
  return { x: foot.x - height / 2, y: top, width: height, height };
}

/**
 * One anchor per monster in `state.monsters`. `null` when the head is behind the camera or off the canvas,
 * and for every monster while the opening camera move runs (the fitted pose is not the drawn pose then).
 */
export function monsterAnchors3d(
  index: MazeIndex,
  pose: CameraPose,
  canvas: CanvasSize,
  config: GameConfig,
  prev: GameState,
  state: GameState,
  alpha: number,
  reduceMotion: boolean,
): (CanvasAnchor | null)[] {
  const progress = state.resetEpoch > 0 ? 1 : introProgress(state.tick, config.tickRate, reduceMotion);
  return state.monsters.map((_, i) => {
    if (progress < 1) return null;
    const xy = interpolatedXY(index, prev, state, i, alpha);
    const at = toScene(xy.x, xy.y, 0);
    const height = MONSTER_HEIGHTS[i] ?? MONSTER_HEIGHTS[0]!;
    const foot = monsterFootprint(i, monsterForm(state, i, config, reduceMotion));
    const factor = actorScaleFactor(pose, canvas, at.x, at.z, ACTOR_REFERENCE_HEIGHT_M, foot);
    const p = projectToCanvas(pose, canvas, { x: at.x, y: height * factor, z: at.z });
    return p !== null && insideCanvas(p, canvas) ? { x: p.x, y: p.y } : null;
  });
}
