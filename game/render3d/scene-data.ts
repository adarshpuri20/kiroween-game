// Scene data: the single deterministic entry point for everything the 3D scene is built from.
// Pure, no Three.js. Inputs are the Maze and maze.seed only.
import type { Maze } from "../../maze/types";
import { buildMazeIndex, positionToXY } from "../../planner/maze-index";
import { mazeExtent } from "../render/extent";
import type { Extent } from "../render/layout";
import { buildBuildings, buildingGrid, mergeBuildingGeometry, type BuildingSpec, type RoofBuffers, type WallBuffers } from "./buildings";
import { lampPositions } from "./lamps";
import { starPoints } from "./stars";
import { buildStreets, SIDEWALK_WIDTH, STREET_WIDTH, type StreetGeometry } from "./streets";
import { toScene, type Vec3 } from "./world";

export const STAR_COUNT = 400;

export type SceneData = {
  streets: StreetGeometry;
  buildings: { specs: BuildingSpec[]; walls: WallBuffers; roofs: RoofBuffers };
  lamps: Vec3[];
  stars: Float32Array;
  treats: Vec3[];
  powerUps: Vec3[];
  /** Local_Plane extent including the street half-width and the sidewalk. */
  extent: Extent;
};

export function buildSceneData(maze: Maze): SceneData {
  const index = buildMazeIndex(maze);
  const specs = buildBuildings(maze);
  const reach = STREET_WIDTH / 2 + SIDEWALK_WIDTH;
  const e = mazeExtent(maze);
  return {
    streets: buildStreets(maze.corridors),
    buildings: { specs, ...mergeBuildingGeometry(buildingGrid(maze), specs) },
    lamps: lampPositions(maze),
    stars: starPoints(maze.seed, STAR_COUNT),
    treats: maze.treats.map((t) => {
      const p = positionToXY(index, { kind: "corridor", corridorId: t.corridorId, distance: t.distance });
      return toScene(p.x, p.y, 0);
    }),
    powerUps: maze.powerUps.map((p) => {
      const xy = positionToXY(index, { kind: "junction", junctionId: p.junctionId });
      return toScene(xy.x, xy.y, 0);
    }),
    extent: { minX: e.minX - reach, minY: e.minY - reach, maxX: e.maxX + reach, maxY: e.maxY + reach },
  };
}
