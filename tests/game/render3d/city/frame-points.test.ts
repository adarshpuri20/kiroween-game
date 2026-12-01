// Feature: visual-city-shape, task 10.1: frame points and the slab fit
// **Validates: Requirements 7.3, 8.1, 8.2, 8.4**
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { fitCameraToPoints, projectToCanvas, slabFitMargins, TILT_DEG, idleDrift } from "../../../../game/render3d/camera";
import { CAMERA_FIT_MODE, convexHull, framePoints } from "../../../../game/render3d/city/frame-points";
import { MAX_HEIGHT } from "../../../../game/render3d/city/max-height";
import { DECK_BOTTOM_Y } from "../../../../game/render3d/city/slab-mesh";
import type { CameraFitMode } from "../../../../game/render3d/city/frame-points";
import type { Ring } from "../../../../game/render3d/city/ring";
import { propConfig } from "../../../support/prop-config";

const outline: Ring = [[-100, -60], [100, -60], [120, 40], [0, 80], [-100, 40]];
const viewports = [
  { width: 1280, height: 720 }, { width: 1920, height: 1080 }, { width: 1080, height: 1729 },
  { width: 720, height: 1280 }, { width: 2560, height: 1097 }, { width: 1536, height: 864 },
];

describe("MAX_HEIGHT and margins", () => {
  it("MAX_HEIGHT is 45 and the tilt stays 35", () => {
    expect(MAX_HEIGHT).toBe(45);
    expect(TILT_DEG).toBe(35);
  });
  it("slabFitMargins follows the formula", () => {
    expect(slabFitMargins({ width: 1920, height: 1080 })).toEqual({ side: 41, top: 84, bottom: 32 });
    expect(slabFitMargins({ width: 720, height: 300 })).toEqual({ side: 17, top: 84, bottom: 32 });
    // Below 720 px wide the compact HUD is four rows deep, so the map starts below it.
    expect(slabFitMargins({ width: 400, height: 300 })).toEqual({ side: 16, top: 166, bottom: 32 });
  });
});

describe("framePoints", () => {
  it("hull drops interior points and, in roofs mode, emits three heights per hull vertex", () => {
    const hull = convexHull([[0, 0], [10, 0], [10, 10], [0, 10], [5, 5]]);
    expect(hull).toHaveLength(4);
    const pts = framePoints(outline, [{ ring: [[0, 0], [5, 0], [5, 5]] }], "roofs");
    const ys = new Set(pts.map((p) => p.y));
    expect([...ys].sort((a, b) => a - b)).toEqual([DECK_BOTTOM_Y, 0, MAX_HEIGHT]);
    expect(pts.length % 3).toBe(0);
  });
  it("is deterministic", () => {
    expect(JSON.stringify(framePoints(outline))).toBe(JSON.stringify(framePoints(outline)));
  });
  it("defaults to slab mode: slab bottom and ground only, building rings ignored", () => {
    expect(CAMERA_FIT_MODE).toBe("slab");
    const far: Ring = [[900, 900], [950, 900], [950, 950]];
    const pts = framePoints(outline, [{ ring: far }]);
    expect(new Set(pts.map((p) => p.y))).toEqual(new Set([DECK_BOTTOM_Y, 0]));
    expect(pts).toEqual(framePoints(outline, [], "slab"));
  });
  it("roofs mode adds MAX_HEIGHT points and building rings", () => {
    const pts = framePoints(outline, [{ ring: [[0, 0], [5, 0], [5, 5]] }], "roofs");
    expect(new Set(pts.map((p) => p.y))).toEqual(new Set([DECK_BOTTOM_Y, 0, MAX_HEIGHT]));
  });
});

describe("Property 28: Camera fit covers the slab", () => {
  // Feature: visual-gothic-tracking, Property 28: Camera fit covers the slab
  // **Validates: Requirements 3.7, 3.8**
  it("slab outline points fit in either mode; roofs frame points contain the slab frame points", () => {
    const ringArb = fc.array(fc.tuple(fc.integer({ min: -300, max: 300 }), fc.integer({ min: -300, max: 300 })), { minLength: 3, maxLength: 8 });
    fc.assert(
      fc.property(ringArb, ringArb, fc.constantFrom(...viewports), fc.constantFrom<CameraFitMode>("slab", "roofs"), (slab, bring, canvas, mode) => {
        const o = slab as Ring;
        const blds = [{ ring: bring as Ring }];
        const m = slabFitMargins(canvas);
        const pts = framePoints(o, blds, mode);
        const pose = fitCameraToPoints(pts, canvas, m, TILT_DEG);
        // Roofs mode covers the slab mode: it keeps every ground and slab-bottom point of the slab outline hull.
        const key = (p: { x: number; y: number; z: number }) => `${p.x},${p.y},${p.z}`;
        const roofKeys = new Set(framePoints(o, [], "roofs").map(key));
        const subset = framePoints(o, [], "slab").every((p) => roofKeys.has(key(p)));
        const ground = framePoints(o, [], "slab");
        const inside = ground.every((p) => {
          const q = projectToCanvas(pose, canvas, p);
          return q !== null && q.x >= m.side - 1 && q.x <= canvas.width - m.side + 1 && q.y >= m.top - 1 && q.y <= canvas.height - m.bottom + 1;
        });
        return subset && inside;
      }),
      propConfig("camera fit covers the slab"),
    );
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
