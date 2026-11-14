// Interpolated_Position shared by Renderer_2D and Renderer_3D. Pure, no I/O.
import { type MazeIndex, positionToXY } from "../../planner/maze-index";
import type { Position } from "../../planner/types";
import type { GameState } from "../sim/state";

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Local_Plane position (metres) of Woody or Wolfy between `prev` and `state`.
 * `alpha` is clamped to 0..1. When `resetEpoch` differs, the current position is returned.
 */
export function interpolatedXY(
  index: MazeIndex,
  prev: GameState,
  state: GameState,
  which: "woody" | "wolfy",
  alpha: number,
): { x: number; y: number } {
  const cur = positionToXY(index, state[which].pos as Position);
  if (prev.resetEpoch !== state.resetEpoch) return cur;
  const before = positionToXY(index, prev[which].pos as Position);
  const t = Math.min(1, Math.max(0, alpha));
  return { x: lerp(before.x, cur.x, t), y: lerp(before.y, cur.y, t) };
}
