// Feature: render-3d, Property 11: Pickup visibility
// **Validates: Requirements 8.1, 8.2, 8.4, 8.5, 8.6, 8.7**
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  applyVisibility,
  powerUpPulseScale,
  visiblePowerUpIndices,
  visibleTreatIndices,
} from "../../../game/render3d/pickups";
import { fitCamera, projectToCanvas, RENDER3D_MARGIN, TILT_DEG } from "../../../game/render3d/camera";
import {
  pickupScale,
  POWERUP_TARGET_PX,
  POWERUP_WIDTH_M,
  TREAT_TARGET_PX,
  TREAT_WIDTH_M,
} from "../../../game/render3d/readability";
import { SIDEWALK_WIDTH, STREET_WIDTH } from "../../../game/render3d/streets";
import { mazeExtent } from "../../../game/render/extent";
import { gaslampAvailable, gaslampMaze, gaslampName } from "../../support/gaslamp";
import { propConfig } from "../../support/prop-config";

describe("pickups", () => {
  it("Property 11: visible indices are exactly the false entries", () => {
    const flags = fc.array(fc.boolean(), { maxLength: 200 });
    fc.assert(
      fc.property(flags, flags, (eaten, taken) => {
        const expectIds = (a: boolean[]) => a.flatMap((v, i) => (v ? [] : [i]));
        const t = visibleTreatIndices(eaten);
        const p = visiblePowerUpIndices(taken);
        const count = { value: -1 };
        applyVisibility(count, t);
        return (
          Array.from(t).join() === expectIds(eaten).join() &&
          Array.from(p).join() === expectIds(taken).join() &&
          count.value === eaten.filter((v) => !v).length
        );
      }),
      propConfig("pickup visibility"),
    );
  });

  it("a fresh round shows every item", () => {
    const ids = visibleTreatIndices([false, false, false]);
    expect(Array.from(ids)).toEqual([0, 1, 2]);
    expect(visiblePowerUpIndices([false, false]).length).toBe(2);
  });

  it("an eaten item disappears", () => {
    expect(Array.from(visibleTreatIndices([false, true, false]))).toEqual([0, 2]);
  });

  it.skipIf(!gaslampAvailable)(gaslampName("Property 10: pickup size is pure and reaches the pixel target"), () => {
    if (gaslampMaze === null) return;
    const canvas = { width: 1280, height: 720 };
    const e = mazeExtent(gaslampMaze);
    const pad = STREET_WIDTH / 2 + SIDEWALK_WIDTH;
    const ext = { minX: e.minX - pad, minY: e.minY - pad, maxX: e.maxX + pad, maxY: e.maxY + pad };
    const pose = fitCamera(ext, canvas, RENDER3D_MARGIN, TILT_DEG);
    const cases = [
      { w: TREAT_WIDTH_M, target: TREAT_TARGET_PX, min: 6, y: 1.6 },
      { w: POWERUP_WIDTH_M, target: POWERUP_TARGET_PX, min: 14, y: 2.4 },
    ];
    fc.assert(
      fc.property(fc.double({ min: 0, max: 1, noNaN: true }), fc.double({ min: 0, max: 1, noNaN: true }), (u, v) => {
        const x = e.minX + u * (e.maxX - e.minX);
        const z = -(e.minY + v * (e.maxY - e.minY));
        for (const c of cases) {
          const k = pickupScale(pose, canvas, ext, c.w, c.target);
          if (k !== pickupScale(pose, canvas, ext, c.w, c.target)) return false;
          const half = (c.w * k) / 2;
          const a = projectToCanvas(pose, canvas, { x: x - half, y: c.y * k, z });
          const b = projectToCanvas(pose, canvas, { x: x + half, y: c.y * k, z });
          if (!a || !b || Math.abs(b.x - a.x) < c.min) return false;
        }
        return true;
      }),
      propConfig("pickup size"),
    );
  });

  it("Property 11: pulse is exactly 1 with Reduce_Motion and varies within 1..1.12 otherwise", () => {
    const seen = new Set<number>();
    for (let tick = 0; tick < 200; tick++) {
      expect(powerUpPulseScale(tick, true)).toBe(1);
      const s = powerUpPulseScale(tick, false);
      expect(s).toBeGreaterThanOrEqual(1);
      expect(s).toBeLessThanOrEqual(1.12);
      seen.add(s);
    }
    expect(seen.size).toBeGreaterThanOrEqual(2);
  });

  it("pulse scale is 1 when Reduce_Motion is on and within 1..1.12 otherwise", () => {
    for (let tick = 0; tick < 400; tick += 7) {
      expect(powerUpPulseScale(tick, true)).toBe(1);
      const s = powerUpPulseScale(tick, false);
      expect(s).toBeGreaterThanOrEqual(1);
      expect(s).toBeLessThanOrEqual(1.12);
    }
    expect(powerUpPulseScale(0, false)).toBeCloseTo(1.06, 12);
    expect(powerUpPulseScale(15 * (Math.PI / 2), false)).toBeCloseTo(1.12, 12);
  });
});
