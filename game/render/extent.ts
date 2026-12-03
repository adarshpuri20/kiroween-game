// Maze extent and render margins shared by Renderer_2D and Renderer_3D. Pure, no I/O.
import type { Maze } from "../../maze/types";
import type { Extent } from "./layout";

/** Room for the HUD at the top, and the HTML attribution label at the bottom. */
export const RENDER_MARGIN = { side: 24, top: 84, bottom: 32 } as const;

/**
 * Bounding box of all corridor points and junctions, in Local_Plane metres. With `yawDeg` the points are first turned
 * into the screen axes of a camera at that Grid_Yaw (play-feel 3.3), so the box is the one the 2D view shows.
 */
export function mazeExtent(maze: Maze, yawDeg = 0): Extent {
  const a = (yawDeg * Math.PI) / 180;
  const c = Math.cos(a);
  const s = Math.sin(a);
  const turn = (x: number, y: number): [number, number] => (yawDeg ? [x * c + y * s, -x * s + y * c] : [x, y]);
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const corridor of maze.corridors) {
    for (const [px, py] of corridor.polyline) {
      const [x, y] = turn(px, py);
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
  for (const j of maze.junctions) {
    const [x, y] = turn(j.x, j.y);
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  if (minX > maxX) return { minX: 0, minY: 0, maxX: 0, maxY: 0 };
  return { minX, minY, maxX, maxY };
}
