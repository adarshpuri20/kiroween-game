// Task 15.2 (F2): every Actor_Disc, den and pickup position lies inside the Slab_Outline, at least the margin from its edge.
import { describe, expect, it } from "vitest";
import { buildMazeIndex, positionToXY } from "../../../../planner/maze-index";
import { distanceToSegment, pointInRing } from "../../../../game/render3d/city/ring";
import type { Point, Ring } from "../../../../game/render3d/city/ring";
import { SLAB_MARGIN_M } from "../../../../game/render3d/city/slab-outline";
import { buildSceneData } from "../../../../game/render3d/scene-data";
import { ACTOR_FOOTPRINT_CAP_M, DISC_MAX_M, DISC_SCALE } from "../../../../game/render3d/readability";
import { toScene } from "../../../../game/render3d/world";
import { validateCity } from "../../../../game/render3d/city/loader";
import { loadGaslampMaze } from "../../../support/gaslamp";
import { gaslampBuildings, gaslampBuildingsAvailable, gaslampBuildingsName } from "../../../support/gaslamp-buildings";

/** One outline grid cell (SLAB_GRID_M = 2 m) plus the simplify tolerance: the slack the contour is allowed. */
const GRID_ALLOWANCE_M = 2.5;

function distToRing(p: Point, ring: Ring): number {
  let best = Infinity;
  for (let i = 0; i < ring.length; i++) {
    best = Math.min(best, distanceToSegment(p, ring[i] as Point, ring[(i + 1) % ring.length] as Point));
  }
  return best;
}

function worstMargin(withCity: boolean): { min: number; outside: number } {
  const maze = loadGaslampMaze()!;
  const city = withCity ? validateCity(gaslampBuildings!, maze) : null;
  const ring = buildSceneData(maze, city).slab.outline as Ring;
  const index = buildMazeIndex(maze);
  const pts: Point[] = [];
  for (const id of [maze.puppyStart, maze.den]) {
    const p = positionToXY(index, { kind: "junction", junctionId: id });
    pts.push([p.x, -p.y]);
  }
  for (const t of maze.treats) {
    const p = positionToXY(index, { kind: "corridor", corridorId: t.corridorId, distance: t.distance });
    const s = toScene(p.x, p.y, 0);
    pts.push([s.x, s.z]);
  }
  for (const u of maze.powerUps) {
    const p = positionToXY(index, { kind: "junction", junctionId: u.junctionId });
    pts.push([p.x, -p.y]);
  }
  let min = Infinity;
  let outside = 0;
  for (const p of pts) {
    if (!pointInRing(p, ring)) outside++;
    min = Math.min(min, distToRing(p, ring));
  }
  return { min, outside };
}

describe("slab contains actors, den and pickups (F2)", () => {
  it("the widest Actor_Disc radius fits inside the margin less the grid allowance", () => {
    expect(DISC_MAX_M / 2).toBeLessThanOrEqual(SLAB_MARGIN_M - GRID_ALLOWANCE_M);
    // Uncapped, the footprint cap (28 m) times DISC_SCALE gives a 22.4 m radius, past the 20 m margin.
    expect(DISC_SCALE * ACTOR_FOOTPRINT_CAP_M / 2).toBeGreaterThan(SLAB_MARGIN_M);
  });

  const available = loadGaslampMaze() !== null;
  it.skipIf(!available || !gaslampBuildingsAvailable)(gaslampBuildingsName("real Gaslamp scene"), () => {
    const r = worstMargin(true);
    expect(r.outside).toBe(0);
    expect(r.min).toBeGreaterThanOrEqual(SLAB_MARGIN_M - GRID_ALLOWANCE_M);
  });
  it.skipIf(!available)("real Gaslamp scene without buildings", () => {
    const r = worstMargin(false);
    expect(r.outside).toBe(0);
    expect(r.min).toBeGreaterThanOrEqual(SLAB_MARGIN_M - GRID_ALLOWANCE_M);
  });
});
