// visual-gothic-tracking task 5.5 (C1): the new silhouette minimums, as examples.
// Pitch at least 50 degrees, merlons at least 1.5 m wide and 1.2 m tall, turret cap ratio, tower rise at least 8 m.
// **Validates: Requirements 4.2, 4.3, 4.4, 4.5**
import { describe, expect, it } from "vitest";
import {
  COPING_H_M, MERLON_H_M, MERLON_LEN_M, MIN_PITCH_DEG, addGable, addHip, addParapet,
} from "../../../../game/render3d/city/roof-gothic";
import { createRoofMesh } from "../../../../game/render3d/city/roof-mesh";
import type { RoofFeatureBuffers } from "../../../../game/render3d/city/roof-mesh";
import { TURRET_MIN_AREA_M2 } from "../../../../game/render3d/city/roof-style";
import {
  TOWER_MAX_RISE_M, TOWER_MIN_RISE_M, TURRET_CAP_HEIGHT_M, TURRET_CAP_RADIUS_M, TURRET_HEIGHT_M, TURRET_RADIUS_M,
  addGothicRoof, addTurret,
} from "../../../../game/render3d/city/roof-towers";
import type { Ring } from "../../../../game/render3d/city/ring";

const rect = (w: number, h: number): Ring => [[0, 0], [w, 0], [w, h], [0, h]];
const maxY = (b: RoofFeatureBuffers): number => {
  let m = -Infinity;
  for (let i = 1; i < b.positions.length; i += 3) m = Math.max(m, b.positions[i] as number);
  return m;
};
const deg = (rad: number): number => (rad * 180) / Math.PI;

describe("C1 silhouette minimums", () => {
  it("a gable is at least 50 degrees steep, and one too wide for the rise cap is refused", () => {
    const m = createRoofMesh();
    const rise = addGable(m, rect(30, 10), 0);
    expect(rise).not.toBeNull();
    expect(maxY(m.build())).toBeCloseTo(rise as number, 5);
    expect(deg(Math.atan((rise as number) / 5))).toBeGreaterThanOrEqual(MIN_PITCH_DEG - 1e-6);
    expect(addGable(createRoofMesh(), rect(40, 30), 0)).toBeNull();
  });

  it("a hip is at least 50 degrees steep on every slope", () => {
    const m = createRoofMesh();
    const rise = addHip(m, rect(20, 12), 0) as number;
    const b = m.build();
    let run = Infinity;
    for (let i = 0; i < b.positions.length; i += 3) {
      if (Math.abs((b.positions[i + 1] as number) - rise) < 1e-6) run = Math.min(run, b.positions[i] as number);
    }
    expect(run).toBeGreaterThan(0);
    expect(deg(Math.atan(rise / run))).toBeGreaterThanOrEqual(MIN_PITCH_DEG - 1e-3); // Float32 positions
  });

  it("merlons are at least 1.5 m wide and 1.2 m tall", () => {
    expect(MERLON_LEN_M).toBeGreaterThanOrEqual(1.5);
    expect(MERLON_H_M).toBeGreaterThanOrEqual(1.2);
    const m = createRoofMesh();
    addParapet(m, rect(20, 20), 0);
    expect(maxY(m.build())).toBeCloseTo(COPING_H_M + MERLON_H_M, 5);
  });

  it("turrets start at 150 m² and the cap is at least 1.5 x the turret diameter tall", () => {
    expect(TURRET_MIN_AREA_M2).toBe(150);
    expect(MIN_PITCH_DEG).toBeGreaterThanOrEqual(55);
    expect(TURRET_CAP_HEIGHT_M).toBeGreaterThanOrEqual(1.5 * TURRET_RADIUS_M * 2);
    expect(TURRET_CAP_HEIGHT_M).toBeGreaterThanOrEqual(1.5 * TURRET_CAP_RADIUS_M * 2);
    const m = createRoofMesh();
    addTurret(m, [0, 0], 10);
    expect(maxY(m.build())).toBeCloseTo(10 + TURRET_HEIGHT_M + TURRET_CAP_HEIGHT_M, 5);
    expect(TURRET_HEIGHT_M + TURRET_CAP_HEIGHT_M).toBeLessThanOrEqual(TOWER_MAX_RISE_M);
  });

  it("a tower stands at least 8 m above its base roofline and never above 14 m over the wall", () => {
    const cases: { ring: Ring; base: "gable" | "hip" | "parapet"; roofline: number }[] = [
      // 7.2 m wide: at 58 degrees the gable rises 5.8 m, inside the 6 m a tower leaves for its base roof
      { ring: rect(30, 7.2), base: "gable", roofline: Math.tan((MIN_PITCH_DEG * Math.PI) / 180) * 3.6 },
      { ring: rect(40, 30), base: "hip", roofline: 6 },
      { ring: rect(40, 30), base: "parapet", roofline: COPING_H_M },
    ];
    for (const tower of ["spire", "bell"] as const) {
      for (const c of cases) {
        for (const variant of [0, 1, 2, 3, 4]) {
          const m = createRoofMesh();
          m.setTint([0.1, 0.1, 0.1], 1);
          addGothicRoof(m, { ring: c.ring, height: 20, plan: { base: c.base, turrets: 0, tower }, variant });
          const top = maxY(m.build()) - 20;
          expect(top, `${tower} ${c.base} v${variant}`).toBeGreaterThanOrEqual(c.roofline + TOWER_MIN_RISE_M - 1e-3);
          expect(top).toBeLessThanOrEqual(TOWER_MAX_RISE_M + 1e-3);
        }
      }
    }
  });
});
