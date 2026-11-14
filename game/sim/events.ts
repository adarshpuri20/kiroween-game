// Input events and direction vectors for the Simulation. Pure data, no I/O.
import type { Vec } from "../../planner/types";

export type Dir = "up" | "down" | "left" | "right";

export type InputEvent =
  | { type: "dir"; dir: Dir }
  | { type: "pause" } // P or Esc
  | { type: "blur" } // window lost focus
  | { type: "playAgain" }; // game over action

/** Unit vectors in the Local_Plane (x east, y north). */
export const DIR_VECTORS: Readonly<Record<Dir, Vec>> = {
  up: { x: 0, y: 1 },
  down: { x: 0, y: -1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};

export function dirVector(dir: Dir): Vec {
  return DIR_VECTORS[dir];
}
