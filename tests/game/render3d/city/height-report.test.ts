// visual-gothic-tracking task 5.5 (C3): building height report on the real Gaslamp city, and the camera fit comparison.
// Report only: nothing here changes heights or the fit mode.
// **Validates: Requirements 3.1, 3.2, 3.7, 3.8**
import { describe, expect, it } from "vitest";
import { fitCameraToPoints, projectToCanvas, slabFitMargins, TILT_DEG } from "../../../../game/render3d/camera";
import { DETAIL } from "../../../../game/render3d/city/detail-config";
import { framePoints } from "../../../../game/render3d/city/frame-points";
import { UNKNOWN_HEIGHT_MIN_M, UNKNOWN_HEIGHT_SPAN } from "../../../../game/render3d/city/loader";
import { MAX_HEIGHT } from "../../../../game/render3d/city/max-height";
import type { Ring } from "../../../../game/render3d/city/ring";
import { buildCity } from "../../../../game/render3d/city/scene-city";
import { gaslampMaze, gaslampName } from "../../../support/gaslamp";
import { gaslampBuildings, gaslampBuildingsAvailable, gaslampBuildingsName } from "../../../support/gaslamp-buildings";
import { gaslampCity } from "../../../support/gaslamp-city";
import { TEST_VIEWPORTS } from "../../../support/test-viewports";

const median = (a: number[]): number => {
  const s = [...a].sort((x, y) => x - y);
  const m = s.length >> 1;
  return s.length % 2 ? (s[m] as number) : ((s[m - 1] as number) + (s[m] as number)) / 2;
};

describe("C3 height report (real Gaslamp)", () => {
  it.skipIf(!gaslampBuildingsAvailable || !gaslampMaze)(gaslampBuildingsName(gaslampName("min, median and max building height and the camera fit comparison")), () => {
    const maze = gaslampMaze!;
    const built = buildCity(maze, gaslampCity(maze), DETAIL);
    const feet = built.city!.footprints;
    // One entry per building id (sub-parts share the height).
    const byId = new Map<number, { raw: number; height: number }>();
    for (const f of feet) byId.set(f.id, { raw: f.rawHeight, height: f.height });
    const entries = new Map(gaslampBuildings!.buildings.map((e) => [e.id, e]));
    let tagged = 0, levels = 0, seeded = 0;
    for (const id of byId.keys()) {
      const e = entries.get(id);
      if (e?.height !== undefined) tagged++;
      else if (e?.levels !== undefined) levels++;
      else seeded++;
    }
    const heights = [...byId.values()].map((v) => v.height);
    const raws = [...byId.values()].map((v) => v.raw);
    const min = Math.min(...heights);
    const med = median(heights);
    const max = Math.max(...heights);
    console.log(`C3 HEIGHTS buildings ${heights.length} min ${min} median ${med} max ${max} (raw max ${Math.max(...raws)}); source: height tag ${tagged}, levels ${levels}, seeded ${seeded}`);
    expect(max).toBeLessThanOrEqual(MAX_HEIGHT);
    // Seeded buildings (no tag) stay in 12 to 36 m.
    for (const id of byId.keys()) {
      const e = entries.get(id);
      if (e && e.height === undefined && e.levels === undefined) {
        const h = (byId.get(id) as { raw: number }).raw;
        expect(h).toBeGreaterThanOrEqual(UNKNOWN_HEIGHT_MIN_M);
        expect(h).toBeLessThanOrEqual(UNKNOWN_HEIGHT_MIN_M + UNKNOWN_HEIGHT_SPAN - 1);
      }
    }
    expect(tagged + levels + seeded).toBe(byId.size);

    // Camera: "slab" fit against "roofs" fit, and the slab fill (extent of the slab frame points) under each.
    const rings: { ring: Ring }[] = feet.map((f) => ({ ring: f.ring.map((p): [number, number] => [p[0], -p[1]]) }));
    const slabPts = framePoints(built.outline, rings, "slab");
    const roofPts = framePoints(built.outline, rings, "roofs");
    for (const v of TEST_VIEWPORTS.slice(0, 4)) {
      const canvas = { width: v.width, height: v.height };
      const margins = slabFitMargins(canvas);
      const slab = fitCameraToPoints(slabPts, canvas, margins, TILT_DEG);
      const roofs = fitCameraToPoints(roofPts, canvas, margins, TILT_DEG);
      const dist = (p: typeof slab): number => Math.hypot(p.position.x - p.target.x, p.position.y - p.target.y, p.position.z - p.target.z);
      const fill = (p: typeof slab): number => {
        let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
        for (const q of slabPts) {
          const s = projectToCanvas(p, canvas, q)!;
          x0 = Math.min(x0, s.x); x1 = Math.max(x1, s.x); y0 = Math.min(y0, s.y); y1 = Math.max(y1, s.y);
        }
        return Math.max((x1 - x0) / canvas.width, (y1 - y0) / canvas.height);
      };
      console.log(`C3 CAMERA ${v.width}x${v.height}: distance slab ${dist(slab).toFixed(1)} roofs ${dist(roofs).toFixed(1)}; slab fill slab ${fill(slab).toFixed(3)} roofs ${fill(roofs).toFixed(3)}`);
      // The slab fit never sits further away than the roofs fit, and never fills less of the screen.
      expect(dist(slab)).toBeLessThanOrEqual(dist(roofs) + 1e-6);
      expect(fill(slab)).toBeGreaterThanOrEqual(fill(roofs) - 1e-6);
    }
  });
});
