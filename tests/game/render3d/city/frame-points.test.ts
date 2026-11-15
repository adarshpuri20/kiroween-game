// Feature: visual-city-shape, task 10.1: frame points and the slab fit
// **Validates: Requirements 7.3, 8.1, 8.2, 8.4**
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { fitCameraToPoints, projectToCanvas, slabFitMargins, TILT_DEG, idleDrift } from "../../../../game/render3d/camera";
import { convexHull, framePoints } from "../../../../game/render3d/city/frame-points";
import { MAX_HEIGHT } from "../../../../game/render3d/city/max-height";
import { DECK_BOTTOM_Y } from "../../../../game/render3d/city/slab-mesh";
import type { Ring } from "../../../../game/render3d/city/ring";
import { propConfig } from "../../../support/prop-config";

const outline: Ring = [[-100, -60], [100, -60], [120, 40], [0, 80], [-100, 40]];
const viewports = [
  { width: 1280, height: 720 }, { width: 1920, height: 1080 }, { width: 1080, height: 1729 },
  { width: 720, height: 1280 }, { width: 2560, height: 1097 }, { width: 1536, height: 864 },
];

describe("MAX_HEIGHT and margins", () => {
  it("MAX_HEIGHT is 30 and the tilt stays 35", () => {
    expect(MAX_HEIGHT).toBe(30);
    expect(TILT_DEG).toBe(35);
  });
  it("slabFitMargins follows the formula", () => {
    expect(slabFitMargins({ width: 1920, height: 1080 })).toEqual({ side: 41, top: 84, bottom: 32 });
    expect(slabFitMargins({ width: 400, height: 300 })).toEqual({ side: 16, top: 84, bottom: 32 });
  });
});

describe("framePoints", () => {
  it("hull drops interior points and emits three heights per hull vertex", () => {
    const hull = convexHull([[0, 0], [10, 0], [10, 10], [0, 10], [5, 5]]);
    expect(hull).toHaveLength(4);
    const pts = framePoints(outline, [{ ring: [[0, 0], [5, 0], [5, 5]] }]);
    const ys = new Set(pts.map((p) => p.y));
    expect([...ys].sort((a, b) => a - b)).toEqual([DECK_BOTTOM_Y, 0, MAX_HEIGHT]);
    expect(pts.length % 3).toBe(0);
  });
  it("is deterministic", () => {
    expect(JSON.stringify(framePoints(outline))).toBe(JSON.stringify(framePoints(outline)));
  });
});

describe("fitCameraToPoints with slab margins", () => {
  it("keeps every point and every drift variant inside the margins at all viewports", () => {
    const pts = framePoints(outline);
    for (const canvas of viewports) {
      const m = slabFitMargins(canvas);
      const pose = fitCameraToPoints(pts, canvas, m, TILT_DEG);
      expect(Math.abs(pose.tiltDeg - 35)).toBeLessThanOrEqual(1);
      for (const tick of [0, 150, 300, 450]) {
        const drifted = idleDrift(pose, tick, false);
        for (const p of pts) {
          const q = projectToCanvas(drifted, canvas, p);
          expect(q).not.toBeNull();
          expect(q!.x).toBeGreaterThanOrEqual(m.side - 1);
          expect(q!.x).toBeLessThanOrEqual(canvas.width - m.side + 1);
          expect(q!.y).toBeGreaterThanOrEqual(m.top - 1);
          expect(q!.y).toBeLessThanOrEqual(canvas.height - m.bottom + 1);
        }
      }
    }
  });
  it("property: any point set fits at the fixed tilt", () => {
    const ptArb = fc.record({ x: fc.integer({ min: -500, max: 500 }), y: fc.integer({ min: -4, max: 30 }), z: fc.integer({ min: -500, max: 500 }) });
    fc.assert(
      fc.property(fc.array(ptArb, { minLength: 1, maxLength: 20 }), fc.constantFrom(...viewports), (pts, canvas) => {
        const m = slabFitMargins(canvas);
        const pose = fitCameraToPoints(pts, canvas, m, TILT_DEG);
        if (pose.tiltDeg !== TILT_DEG) return false;
        return pts.every((p) => {
          const q = projectToCanvas(pose, canvas, p);
          return q !== null && q.x >= m.side - 1 && q.x <= canvas.width - m.side + 1 && q.y >= m.top - 1 && q.y <= canvas.height - m.bottom + 1;
        });
      }),
      propConfig("slab fit"),
    );
  });
});
