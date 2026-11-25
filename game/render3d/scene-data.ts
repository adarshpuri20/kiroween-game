// Scene data: the single deterministic entry point for everything the 3D scene is built from.
// Pure, no Three.js. Inputs are the Maze, maze.seed and the validated city (or null).
import type { Maze } from "../../maze/types";
import { buildMazeIndex, positionToXY } from "../../planner/maze-index";
import { mazeExtent } from "../render/extent";
import type { Extent } from "../render/layout";
import { castleCorners, castlePlacement, type CastlePlacement } from "./castle/castle-placement";
import { slabBoxOf } from "./scene-slab-box";
import { DETAIL } from "./city/detail-config";
import type { CityInput } from "./city/loader";
import { buildMist } from "./city/mist";
import type { MistBuffers } from "./city/mist";
import { buildCity, type CityData } from "./city/scene-city";
import { buildDeck, type DeckBuffers } from "./city/slab-mesh";
import { pointInRing } from "./city/ring";
import { placeTrees, selectTrees, type Tree } from "./city/trees";
import { FOG_COLOUR } from "./materials";
import { lampPositions } from "./lamps";
import { starPoints } from "./stars";
import { buildStreets, SIDEWALK_WIDTH, STREET_WIDTH, type StreetGeometry } from "./streets";
import { toScene, type Vec3 } from "./world";

export const STAR_COUNT = 400;

export type SceneData = {
  streets: StreetGeometry;
  /** Null when no Buildings_File was loaded: streets, slab and trees only. */
  city: CityData | null;
  slab: {
    /** Outline as [x, z] Scene_Space points. Empty with no streets. */
    outline: [number, number][];
    deck: DeckBuffers;
    mist: MistBuffers;
  };
  /** Trees kept at DETAIL.treeScale. */
  trees: Tree[];
  lamps: Vec3[];
  /** Street-end points of the wrap portals (from, to of each link), Scene_Space; one glow disc each. */
  portalEnds: Vec3[];
  stars: Float32Array;
  treats: Vec3[];
  powerUps: Vec3[];
  /** Local_Plane extent including the street half-width and the sidewalk. */
  extent: Extent;
  /** Input to `fitCameraToPoints`: the slab points plus the eight castle bounding-box corners (task 2.11). */
  framePoints: Vec3[];
  /** The slab-only fit points (no castle); the reference for "map size kept". */
  slabFramePoints: Vec3[];
  /** Castle placement and scale, from the maze and the slab box. */
  castle: CastlePlacement;
};

export function buildSceneData(maze: Maze, city: CityInput | null = null): SceneData {
  const index = buildMazeIndex(maze);
  const reach = STREET_WIDTH / 2 + SIDEWALK_WIDTH;
  const e = mazeExtent(maze);
  const built = buildCity(maze, city, DETAIL);
  const outline = built.outline.map((p): [number, number] => [p[0], p[1]]);
  const data = built.city;
  const portalJunctions = (maze.portals ?? []).flatMap((p) => [p.from, p.to]);
  const out: SceneData = {
    streets: buildStreets(maze.corridors, maze.treats, maze.powerUps.map((p): [number, number] => {
      const xy = positionToXY(index, { kind: "junction", junctionId: p.junctionId });
      return [xy.x, xy.y];
    }), portalJunctions, (maze.endCaps ?? []).map((c) => c.junctionId)),
    city: data,
    slab: {
      outline,
      deck: buildDeck(outline, data?.green ?? [], data?.plaza ?? []),
      mist: buildMist(outline, FOG_COLOUR),
    },
    trees: selectTrees(
      placeTrees(maze, built.localFootprints, built.localGreen, maze.seed).filter((t) => pointInRing([t.x, -t.y], outline)),
      DETAIL.treeScale,
    ),
    lamps: lampPositions(maze),
    portalEnds: portalJunctions.map((id) => {
      const xy = positionToXY(index, { kind: "junction", junctionId: id });
      return toScene(xy.x, xy.y, 0);
    }),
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
    framePoints: built.framePoints,
    slabFramePoints: built.framePoints,
    castle: { position: { x: 0, y: 0, z: 0 }, denEntryScene: { x: 0, y: 0, z: 0 }, leapHeight: 0, scale: 1 },
  };
  out.castle = castlePlacement(maze, slabBoxOf(out), maze.seed);
  out.framePoints = [...built.framePoints, ...castleCorners(out.castle.position, out.castle.scale)];
  return out;
}
