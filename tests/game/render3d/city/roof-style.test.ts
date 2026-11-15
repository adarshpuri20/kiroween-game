// visual-gothic-tracking task 5.1: roof plan and style rules.
// Feature: visual-gothic-tracking, Property 9: Roof plans are deterministic, non-flat and follow the rules
// **Validates: Requirements 4.1, 4.2, 4.3, 4.4, 4.5, 4.13**
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  SPIRE_SHARE,
  TOWER_POOL,
  TOWER_SHARE,
  TURRET_MIN_AREA_M2,
  TURRET_TWO_AREA_M2,
  convexity,
  planRoofs,
} from "../../../../game/render3d/city/roof-style";
import type { RoofBuildingInput } from "../../../../game/render3d/city/roof-style";
import { ringArea } from "../../../../game/render3d/city/ring";
import type { Ring } from "../../../../game/render3d/city/ring";
import { propConfig } from "../../../support/prop-config";

const rect = (w: number, h: number): Ring => [
  [0, 0],
  [w, 0],
  [w, h],
  [0, h],
];
const lShape: Ring = [
  [0, 0],
  [20, 0],
  [20, 4],
  [4, 4],
  [4, 20],
  [0, 20],
];

const buildingsArb = fc
  .array(
    fc.record({
      w: fc.integer({ min: 2, max: 60 }),
      h: fc.integer({ min: 2, max: 60 }),
      height: fc.integer({ min: 12, max: 45 }),
    }),
    { minLength: 0, maxLength: 60 },
  )
  .map((list): RoofBuildingInput[] => list.map((b, id) => ({ id, ring: rect(b.w, b.h), height: b.height })));

describe("planRoofs examples", () => {
  it("convexity is 1 for a rectangle and below 0.85 for a thin L", () => {
    expect(convexity(rect(10, 10))).toBeCloseTo(1, 9);
    expect(convexity(lShape)).toBeLessThan(0.85);
  });

  it("non-convex and tiny footprints fall back to a parapet", () => {
    const plans = planRoofs(
      [
        { id: 1, ring: lShape, height: 20 },
        { id: 2, ring: rect(5, 5), height: 20 },
      ],
      7,
    );
    // Roof-read fix: MIN_CONVEXITY is 0.5 [was 0.85], so a notched L is planned as a pitched roof (the hip retries
    // shorter runs and a pyramid is the last resort before a parapet). Tiny footprints stay parapets.
    expect(plans[0]?.base).not.toBe("parapet");
    expect(plans[1]?.base).toBe("parapet");
  });

  it("turrets: none under 150 m2, one from 150, two from 800", () => {
    expect([TURRET_MIN_AREA_M2, TURRET_TWO_AREA_M2]).toEqual([150, 800]);
    const plans = planRoofs(
      [
        { id: 0, ring: rect(10, 10), height: 20 },
        { id: 1, ring: rect(20, 20), height: 20 },
        { id: 2, ring: rect(40, 30), height: 20 },
      ],
      1,
    );
    expect(plans.map((p) => p.turrets)).toEqual([0, 1, 2]);
  });

  it("one building is its own tower pool and gets a tower", () => {
    expect(planRoofs([{ id: 0, ring: rect(10, 10), height: 20 }], 3)[0]?.tower).not.toBeNull();
  });

  it("empty input gives an empty plan", () => {
    expect(planRoofs([], 1)).toEqual([]);
  });
});

describe("Property 9: Roof plans are deterministic, non-flat and follow the rules", () => {
  it("is deterministic, every building has a base, turrets follow area", () => {
    fc.assert(
      fc.property(buildingsArb, fc.integer(), (buildings, seed) => {
        const a = planRoofs(buildings, seed);
        expect(planRoofs(buildings, seed)).toEqual(a);
        expect(a.length).toBe(buildings.length);
        a.forEach((plan, i) => {
          expect(["parapet", "gable", "hip"]).toContain(plan.base);
          const area = ringArea((buildings[i] as RoofBuildingInput).ring);
          const want = area >= TURRET_TWO_AREA_M2 ? 2 : area >= TURRET_MIN_AREA_M2 ? 1 : 0;
          expect(plan.turrets).toBe(want);
        });
      }),
      propConfig("roof plan base and turrets"),
    );
  });

  it("towers: ceil(0.6 x pool) among the tallest 30%, none outside the pool", () => {
    fc.assert(
      fc.property(buildingsArb, fc.integer(), (buildings, seed) => {
        const plans = planRoofs(buildings, seed);
        const n = buildings.length;
        const pool = [...buildings]
          .sort((x, y) => y.height - x.height || x.id - y.id)
          .slice(0, Math.ceil(TOWER_POOL * n))
          .map((b) => b.id);
        const towerIds = buildings.filter((_, i) => plans[i]?.tower !== null).map((b) => b.id);
        expect(towerIds.length).toBe(Math.ceil(TOWER_SHARE * pool.length));
        for (const id of towerIds) expect(pool).toContain(id);
        const spires = plans.filter((p) => p.tower === "spire").length;
        expect(spires).toBe(Math.round(SPIRE_SHARE * towerIds.length));
      }),
      propConfig("roof plan towers"),
    );
  });
});
