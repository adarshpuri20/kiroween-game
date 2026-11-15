/**
 * Building heights and street targets (visual-gothic-tracking task 4.1, Requirement 3).
 * A building height is the tag height, the levels height or the seeded height (loader.ts), limited to
 * MAX_HEIGHT by `clampHeight`. Nothing limits a height to keep a street visible; see-through fade does that.
 * Pure and deterministic: no Three.js, no randomness. Scene z = -y of the Local_Plane.
 */
import type { Maze } from "../../../maze/types";
import { MAX_HEIGHT, clampHeight } from "./max-height";

export { MAX_HEIGHT, clampHeight };

/** Spacing (m) of target samples along corridor centrelines. */
export const TARGET_SPACING_M = 3;

type Point2 = readonly [number, number];

/** Targets in scene space [x, z] at y = 0: centreline samples every 3 m plus every junction. */
export function streetTargets(maze: Pick<Maze, "corridors" | "junctions">): Point2[] {
  const out: Point2[] = [];
  for (const j of maze.junctions) out.push([j.x, -j.y]);
  for (const c of maze.corridors) {
    const pl = c.polyline;
    for (let i = 0; i + 1 < pl.length; i++) {
      const a = pl[i] as [number, number];
      const b = pl[i + 1] as [number, number];
      const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / TARGET_SPACING_M));
      for (let k = 0; k <= n; k++) {
        const t = k / n;
        out.push([a[0] + (b[0] - a[0]) * t, -(a[1] + (b[1] - a[1]) * t)]);
      }
    }
  }
  return out;
}
