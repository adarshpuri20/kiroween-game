// visual-city-shape task 17.1: real-footprint clipping, occlusion and outline tests on the committed
// maze/presets/gaslamp.buildings.json (read from disk only, never the network).
// **Validates: Requirements 3.6, 4.3, 6.7**
import { describe, expect, it } from "vitest";
import { CORRIDOR_REACH_M, clipAll } from "../../../../game/render3d/city/clip";
import { DETAIL } from "../../../../game/render3d/city/detail-config";
import { validateCity } from "../../../../game/render3d/city/loader";
import { distanceToSegment, pointInRing, ringArea, segmentsIntersect } from "../../../../game/render3d/city/ring";
import type { Point, Ring } from "../../../../game/render3d/city/ring";
import { buildCity } from "../../../../game/render3d/city/scene-city";
import { gaslampMaze, gaslampName } from "../../../support/gaslamp";
import { gaslampBuildings, gaslampBuildingsAvailable, gaslampBuildingsName } from "../../../support/gaslamp-buildings";
import { VIEWPORTS, firstHidden, prepareCity } from "../../../support/occlusion";

const ready = gaslampBuildingsAvailable && gaslampMaze !== null;
const TOL = 1e-3;

function realCity() {
  const city = validateCity(gaslampBuildings!, gaslampMaze!);
  expect(city, "buildings file bbox matches the maze").not.toBeNull();
  return city!;
}

/** Shortest distance between two segments: 0 when they cross, else the best endpoint-to-segment distance. */
function segmentGap(a: Point, b: Point, c: Point, d: Point): number {
  if (segmentsIntersect(a, b, c, d)) return 0;
  return Math.min(distanceToSegment(a, c, d), distanceToSegment(b, c, d), distanceToSegment(c, a, b), distanceToSegment(d, a, b));
}

describe("real Gaslamp buildings file", () => {
  it("is present, not skipped", () => {
    expect(gaslampBuildingsAvailable).toBe(true);
    expect(gaslampMaze).not.toBeNull();
  });

  it.skipIf(!ready)(gaslampBuildingsName("3.6: no clipped footprint intersects a Street_Corridor"), () => {
    const maze = gaslampMaze!;
    const clipped = clipAll(realCity(), maze);
    expect(clipped.buildings.length).toBeGreaterThan(0);
    const segs: [Point, Point][] = [];
    for (const c of maze.corridors) {
      for (let i = 0; i + 1 < c.polyline.length; i++) segs.push([c.polyline[i] as Point, c.polyline[i + 1] as Point]);
    }
    let worst = Infinity;
    let worstId = -1;
    for (const b of clipped.buildings) {
      const xs = b.ring.map((p) => p[0]);
      const ys = b.ring.map((p) => p[1]);
      const x0 = Math.min(...xs) - CORRIDOR_REACH_M - 1;
      const x1 = Math.max(...xs) + CORRIDOR_REACH_M + 1;
      const y0 = Math.min(...ys) - CORRIDOR_REACH_M - 1;
      const y1 = Math.max(...ys) + CORRIDOR_REACH_M + 1;
      for (const [s, e] of segs) {
        if (Math.max(s[0], e[0]) < x0 || Math.min(s[0], e[0]) > x1 || Math.max(s[1], e[1]) < y0 || Math.min(s[1], e[1]) > y1) continue;
        if (pointInRing(s, b.ring) || pointInRing(e, b.ring)) {
          worst = -1;
          worstId = b.id;
          continue;
        }
        for (let i = 0; i < b.ring.length; i++) {
          const gap = segmentGap(b.ring[i] as Point, b.ring[(i + 1) % b.ring.length] as Point, s, e);
          if (gap < worst) {
            worst = gap;
            worstId = b.id;
          }
        }
      }
    }
    expect(worst, `closest clipped footprint (id ${worstId}) to a centreline`).toBeGreaterThanOrEqual(CORRIDOR_REACH_M - TOL);
  });

  it.skipIf(!ready)(gaslampName("4.3: every building hiding a street point is in the occluder set at the five Test_Viewports"), () => {
    const maze = gaslampMaze!;
    const prep = prepareCity(maze, realCity());
    expect(prep.prisms.length).toBeGreaterThan(0);
    for (const v of VIEWPORTS) expect(prep.poses.some((p) => p.v.width === v.width && p.v.height === v.height)).toBe(true);
    expect(firstHidden(maze, prep)).toBeNull();
  }, 300_000);

  it.skipIf(!ready)(gaslampBuildingsName("6.7: the outline is at most 92% of its own bounding rectangle"), () => {
    const maze = gaslampMaze!;
    const { outline } = buildCity(maze, realCity(), DETAIL);
    expect(outline.length).toBeGreaterThanOrEqual(3);
    const xs = outline.map((p) => p[0]);
    const zs = outline.map((p) => p[1]);
    const box = (Math.max(...xs) - Math.min(...xs)) * (Math.max(...zs) - Math.min(...zs));
    const ratio = ringArea(outline as Ring) / box;
    expect(ratio, `outline area / bounding rectangle = ${ratio}`).toBeLessThanOrEqual(0.92);
  });
});
