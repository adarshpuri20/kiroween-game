// Task 15.1 (F1): every street, kerb, sidewalk, marking and crosswalk vertex lies inside the Slab_Outline.
import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { validateCity } from "../../../../game/render3d/city/loader";
import { distanceToSegment, pointInRing } from "../../../../game/render3d/city/ring";
import type { Point, Ring } from "../../../../game/render3d/city/ring";
import { buildSceneData } from "../../../../game/render3d/scene-data";
import type { SceneData } from "../../../../game/render3d/scene-data";
import { loadGaslampMaze } from "../../../support/gaslamp";
import { gaslampBuildings, gaslampBuildingsAvailable, gaslampBuildingsName } from "../../../support/gaslamp-buildings";
import { syntheticCity } from "../../../support/synthetic-city";

const TOL_M = 0.01;

function distToRing(p: Point, ring: Ring): number {
  let best = Infinity;
  for (let i = 0; i < ring.length; i++) {
    best = Math.min(best, distanceToSegment(p, ring[i] as Point, ring[(i + 1) % ring.length] as Point));
  }
  return best;
}

/** Number of street-mesh vertices (x, z) outside the outline by more than TOL_M, and the worst offender. */
function outside(d: SceneData): { count: number; worst: number } {
  const ring = d.slab.outline as Ring;
  let count = 0;
  let worst = 0;
  for (const k of ["asphalt", "sidewalk", "detail"] as const) {
    const p = d.streets[k].positions;
    for (let i = 0; i < p.length; i += 3) {
      const pt: Point = [p[i] as number, p[i + 2] as number];
      if (pointInRing(pt, ring)) continue;
      const dist = distToRing(pt, ring);
      if (dist > TOL_M) {
        count++;
        worst = Math.max(worst, dist);
      }
    }
  }
  return { count, worst };
}

describe("street geometry stays inside the slab outline (F1)", () => {
  const maze = loadGaslampMaze();
  it.skipIf(!gaslampBuildingsAvailable || !maze)(gaslampBuildingsName("real Gaslamp scene"), () => {
    const city = validateCity(gaslampBuildings!, maze!);
    expect(city).not.toBeNull();
    const r = outside(buildSceneData(maze!, city));
    expect(r, `worst ${r.worst.toFixed(1)} m outside`).toEqual({ count: 0, worst: 0 });
  });

  it.skipIf(!maze)("real Gaslamp scene without buildings", () => {
    expect(outside(buildSceneData(maze!, null))).toEqual({ count: 0, worst: 0 });
  });

  it.skipIf(!maze)("synthetic city on the Gaslamp maze, any seed", () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 5 }), () => {
        const city = syntheticCity(maze!);
        expect(outside(buildSceneData(maze!, city))).toEqual({ count: 0, worst: 0 });
      }),
      { numRuns: 3 },
    );
  });
});
