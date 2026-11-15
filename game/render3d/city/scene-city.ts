/**
 * Pure city build (visual-city-shape task 14.1): clip, keep, heights, facades, roofs, windows, slab outline,
 * frame points. Inputs are the maze and the validated city only; same inputs give the same buffers.
 * With `city = null` there are no buildings and the slab follows the streets alone (Requirement 13.3).
 * Local_Plane rings are [x, y]; every `scene*` field is [x, z] with z = -y.
 */
import type { Maze } from "../../../maze/types";
import type { Vec3 } from "../world";
import type { Detail } from "./budget-model";
import { clipAll, clipRingsTo } from "./clip";
import { buildWalls, buildWallsLow } from "./facade";
import type { BuildingInput, WallBuffers } from "./facade";
import { framePoints } from "./frame-points";
import { capPoses, scaledHeights } from "./heights";
import type { CityInput } from "./loader";
import { buildRoofs, buildRoofsLow } from "./roof";
import type { RoofBuffers } from "./roof";
import { ringArea } from "./ring";
import type { Point, Ring } from "./ring";
import { slabOutline } from "./slab-outline";
import type { Pt, Seg } from "./slab-outline";
import { buildWindowTable } from "./windows";
import type { WindowTable } from "./windows";

export type BuildingSpec = {
  id: number;
  sub: number;
  /** Clipped footprint, Local_Plane. */
  ring: Ring;
  rawHeight: number;
  height: number;
  cap: number;
  areaM2: number;
};

export type CityData = {
  footprints: readonly BuildingSpec[];
  /** The same footprints in scene [x, z]. */
  footprintRings: readonly Ring[];
  walls: WallBuffers;
  wallsLow: WallBuffers;
  roofs: RoofBuffers;
  roofsLow: RoofBuffers;
  windows: WindowTable;
  /** Parks and plazas (clipped) in scene [x, z]. */
  green: readonly Ring[];
  plaza: readonly Ring[];
};

export type CityBuild = {
  city: CityData | null;
  /** Slab outline in scene [x, z]. Empty with no streets. */
  outline: Ring;
  framePoints: Vec3[];
  /** Clipped footprints and parks, Local_Plane, for tree placement. */
  localFootprints: readonly Ring[];
  localGreen: readonly Ring[];
};

const toScene = (r: Ring): Ring => r.map((p): Point => [p[0], -p[1]]);

/** Drops the smallest clipped footprints first (then the lowest id) until `ceil(n * keep)` remain. Order is kept. */
export function keepFootprints<T extends { id: number; sub: number; ring: Ring }>(list: readonly T[], keep: number): T[] {
  const k = Math.min(1, Math.max(0, keep));
  const count = Math.ceil(list.length * k - 1e-9);
  if (count >= list.length) return list.slice();
  const ranked = list
    .map((b, i) => ({ i, a: ringArea(b.ring), id: b.id, sub: b.sub }))
    .sort((p, q) => p.a - q.a || p.id - q.id || p.sub - q.sub);
  const dropped = new Set(ranked.slice(0, list.length - count).map((r) => r.i));
  return list.filter((_, i) => !dropped.has(i));
}

function streetSegments(maze: Pick<Maze, "corridors">): Seg[] {
  const segs: Seg[] = [];
  for (const c of maze.corridors) {
    for (let i = 0; i + 1 < c.polyline.length; i++) segs.push({ a: c.polyline[i] as Pt, b: c.polyline[i + 1] as Pt });
  }
  return segs;
}

export function buildCity(maze: Maze, city: CityInput | null, detail: Detail): CityBuild {
  const segs = streetSegments(maze);
  if (!city) {
    const outline = toScene(slabOutline([], segs));
    return { city: null, outline, framePoints: framePoints(outline), localFootprints: [], localGreen: [] };
  }
  const clipped = clipAll(city, maze);
  const kept = keepFootprints(clipped.buildings, detail.footprintKeep);
  const localRings = kept.map((b) => b.ring);
  const points: Pt[] = localRings.flatMap((r) => r.map((p): Pt => [p[0], p[1]]));
  const outline = toScene(slabOutline(points, segs));
  const sceneRings = localRings.map(toScene);
  const frame = framePoints(outline, sceneRings.map((ring) => ({ ring })));
  const heights = scaledHeights(kept, maze, capPoses(frame));
  const specs: BuildingSpec[] = kept.map((b, i) => ({
    id: b.id, sub: b.sub, ring: b.ring, rawHeight: b.height,
    height: (heights[i] as { height: number }).height, cap: (heights[i] as { cap: number }).cap, areaM2: ringArea(b.ring),
  }));
  const inputs: BuildingInput[] = specs.map((s) => ({ id: s.id, sub: s.sub, ring: s.ring, height: s.height }));
  const walls = buildWalls(inputs, maze.seed, detail.facade);
  // Parks and plazas are not slab inputs: clip them to the outline so none floats in the void (F3).
  const localOutline = toScene(outline);
  const green = clipRingsTo(clipped.green, localOutline);
  const plaza = clipRingsTo(clipped.plaza, localOutline);
  return {
    city: {
      footprints: specs,
      footprintRings: sceneRings,
      walls,
      wallsLow: buildWallsLow(inputs, maze.seed),
      roofs: buildRoofs(inputs, maze.seed, detail.facade),
      roofsLow: buildRoofsLow(inputs, maze.seed),
      windows: buildWindowTable(walls.windowSegments, maze.seed),
      green: green.map(toScene),
      plaza: plaza.map(toScene),
    },
    outline,
    framePoints: frame,
    localFootprints: localRings,
    localGreen: green,
  };
}
