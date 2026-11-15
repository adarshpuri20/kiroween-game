// The real Gaslamp city (validated Buildings_File) for budget tests. Test edge only: read from disk.
// Falls back to the synthetic city only when the buildings file is missing.
import type { CityInput } from "../../game/render3d/city/loader";
import { validateCity } from "../../game/render3d/city/loader";
import type { Maze } from "../../maze/types";
import { gaslampBuildings } from "./gaslamp-buildings";
import { syntheticCity } from "./synthetic-city";

export function gaslampCity(maze: Maze): CityInput {
  const real = gaslampBuildings ? validateCity(gaslampBuildings, maze) : null;
  return real ?? syntheticCity(maze);
}
