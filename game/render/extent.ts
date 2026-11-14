// Maze extent and render margins shared by Renderer_2D and Renderer_3D. Pure, no I/O.
import type { Maze } from "../../maze/types";
import type { Extent } from "./layout";

/** Room for the HUD at the top, and the HTML attribution label at the bottom. */
export const RENDER_MARGIN = { side: 24, top: 84, bottom: 32 } as const;

/** Bounding box of all corridor points and junctions, in Local_Plane metres. */
export function mazeExtent(maze: Maze): Extent {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const c of maze.corridors) {
    for (const [x, y] of c.polyline) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
  for (const j of maze.junctions) {
    if (j.x < minX) minX = j.x;
    if (j.x > maxX) maxX = j.x;
    if (j.y < minY) minY = j.y;
    if (j.y > maxY) maxY = j.y;
  }
  if (minX > maxX) return { minX: 0, minY: 0, maxX: 0, maxY: 0 };
  return { minX, minY, maxX, maxY };
}
