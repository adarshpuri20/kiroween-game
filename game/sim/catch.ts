// Catch test: Woody and Wolfy are within `radius` metres of each other by Path_Length.
import { positionToXY, type MazeIndex } from "../../planner/maze-index";
import { pathLength } from "../../planner/path-length";
import type { Position } from "../../planner/types";

// Corridor `length` and polyline length differ by at most 0.001 m (maze-core), so the
// straight-distance reject keeps a small margin and never rejects a real catch.
const STRAIGHT_MARGIN = 0.002;

/**
 * True when Path_Length(a, b) <= radius, compared in whole millimetres.
 * The straight distance never exceeds the Path_Length, so it rejects cheaply first.
 * A planner error (unknown Position) is not a catch.
 */
export function isCatch(index: MazeIndex, a: Position, b: Position, radius: number): boolean {
  const pa = positionToXY(index, a);
  const pb = positionToXY(index, b);
  if (Math.hypot(pa.x - pb.x, pa.y - pb.y) > radius + STRAIGHT_MARGIN) return false;
  const len = pathLength(index, a, b);
  if (!len.ok) return false;
  return Math.round(len.value * 1000) <= Math.round(radius * 1000);
}
