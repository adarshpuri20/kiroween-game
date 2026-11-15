// Synthetic CityInput for tests: a grid of square blocks over the maze extent with seeded raw heights.
// The real Gaslamp buildings file is not committed yet, so tests build footprints through the same
// pipeline as production (clipAll, scaledHeights, buildCity) from this input. No Math.random.
import type { Maze } from "../../maze/types";
import { mazeExtent } from "../../game/render/extent";
import type { CityInput } from "../../game/render3d/city/loader";
import type { Ring } from "../../game/render3d/city/ring";
import { hash32 } from "../../game/render3d/prng";

export const BLOCK_PITCH_M = 40;
export const BLOCK_SIZE_M = 32;

/** Square blocks on a regular grid, heights 8 to 30 m. Some blocks overlap streets; clipping removes that part. */
export function syntheticCity(maze: Pick<Maze, "seed" | "corridors" | "junctions" | "treats" | "powerUps">, withPark = false): CityInput {
  const e = mazeExtent(maze as Maze);
  const buildings: CityInput["buildings"][number][] = [];
  const green: Ring[] = [];
  let id = 1;
  for (let x = e.minX; x < e.maxX; x += BLOCK_PITCH_M) {
    for (let y = e.minY; y < e.maxY; y += BLOCK_PITCH_M) {
      const ring: Ring = [
        [x, y],
        [x + BLOCK_SIZE_M, y],
        [x + BLOCK_SIZE_M, y + BLOCK_SIZE_M],
        [x, y + BLOCK_SIZE_M],
      ];
      if (withPark && id % 11 === 0) green.push(ring);
      else buildings.push({ id, ring, height: 8 + (hash32(maze.seed, id) % 23) });
      id++;
    }
  }
  return { buildings, green, plaza: [] };
}
