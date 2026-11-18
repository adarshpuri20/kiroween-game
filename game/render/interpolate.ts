// Interpolated_Position shared by Renderer_2D and Renderer_3D. Pure, no I/O.
import { type MazeIndex, positionToXY } from "../../planner/maze-index";
import type { Position } from "../../planner/types";
import type { GameState } from "../sim/state";

import { WRAP_JUMP_M } from "./wrap-model";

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
  which: "woody" | number, // "woody", or a monster index into `monsters`
  alpha: number,
): { x: number; y: number } {
  const posOf = (s: GameState): Position =>
    which === "woody" ? s.woody.pos : (s.monsters[which] ?? s.monsters[0]!).pos;
  const cur = positionToXY(index, posOf(state));
  if (prev.resetEpoch !== state.resetEpoch) return cur;
  const before = positionToXY(index, posOf(prev));
  // A wrap: the actor appears on the other side, never streaks across the map (task 8.16).
  if (Math.hypot(cur.x - before.x, cur.y - before.y) > WRAP_JUMP_M) return cur;
  const t = Math.min(1, Math.max(0, alpha));
  return { x: lerp(before.x, cur.x, t), y: lerp(before.y, cur.y, t) };
}
