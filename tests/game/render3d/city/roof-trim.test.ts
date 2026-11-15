// visual-gothic-tracking task 5.3: roof trim, coarse and detail meshes.
// Feature: visual-gothic-tracking, Property 11: Roof triangles obey the tier allowance
// Feature: visual-gothic-tracking, Property 27: Scene builders are deterministic
// **Validates: Requirements 2.6, 4.9, 4.10, 4.14, 15.2, 15.3**
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { DETAIL } from "../../../../game/render3d/city/detail-config";
import { buildRoofSet } from "../../../../game/render3d/city/roof";
import { planRoofs } from "../../../../game/render3d/city/roof-style";
import { ROOF_ALLOWANCE, fitRoofs, variantAt } from "../../../../game/render3d/city/roof-trim";
import type { RoofBuildingGeometry } from "../../../../game/render3d/city/roof-trim";
import { buildCity } from "../../../../game/render3d/city/scene-city";
import type { Ring } from "../../../../game/render3d/city/ring";
import { gaslampMaze, gaslampName } from "../../../support/gaslamp";
import { gaslampCity } from "../../../support/gaslamp-city";
import { propConfig } from "../../../support/prop-config";
import { syntheticCity } from "../../../support/synthetic-city";
import { buildSyntheticMaze } from "../../../support/synthetic-maze";

const rect = (x: number, y: number, w: number, h: number): Ring => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];

const buildingsArb = fc.array(
  fc.record({
    w: fc.integer({ min: 6, max: 60 }),
    h: fc.integer({ min: 6, max: 60 }),
    height: fc.integer({ min: 12, max: 45 }),
  }),
  { minLength: 1, maxLength: 12 },
);

function geo(list: readonly { w: number; h: number; height: number }[]): RoofBuildingGeometry[] {
  return list.map((b, i) => ({ id: i + 1, ring: rect(i * 100, 0, b.w, b.h), height: b.height, variant: i * 7919 }));
}

describe("Property 11: roof triangles obey the allowance", () => {
  it("total feature triangles are at most the allowance whenever the minimum roofs fit, and every building keeps a roof", () => {
    fc.assert(
      fc.property(buildingsArb, fc.integer({ min: 0, max: 20_000 }), (list, allowance) => {
        const b = geo(list);
        const plans = planRoofs(b, 5);
        const floor = fitRoofs(b, plans, 5, 0);
        const r = fitRoofs(b, plans, 5, allowance);
        const minimum = floor.coarse + floor.detail;
        if (allowance >= minimum) {
          expect(r.fits).toBe(true);
          expect(r.coarse + r.detail).toBeLessThanOrEqual(allowance);
        } else {
          expect(r.fits).toBe(false);
        }
        expect(r.levels.every((l) => l >= 0 && l <= 5)).toBe(true);
        expect(r.variants.length).toBe(b.length);
      }),
      propConfig("roof trim allowance"),
    );
  });

  it("a larger allowance never gives fewer triangles", () => {
    fc.assert(
      fc.property(buildingsArb, fc.integer({ min: 0, max: 8000 }), (list, a) => {
        const b = geo(list);
        const plans = planRoofs(b, 9);
        const lo = fitRoofs(b, plans, 9, a);
        const hi = fitRoofs(b, plans, 9, a + 3000);
        expect(hi.coarse + hi.detail).toBeGreaterThanOrEqual(lo.coarse + lo.detail);
      }),
      propConfig("roof trim monotone"),
    );
  });

  it("the coarse cap holds at the High and Medium shares", () => {
    const b = geo(Array.from({ length: 10 }, () => ({ w: 40, h: 40, height: 30 })));
    const plans = planRoofs(b, 3);
    const r = fitRoofs(b, plans, 3, 6000, 2400);
    expect(r.coarse).toBeLessThanOrEqual(2400);
    expect(r.coarse + r.detail).toBeLessThanOrEqual(6000);
  });

  it("trim levels remove merlons first, then second turrets, towers and turrets (task 5.5 order)", () => {
    const plan = { base: "parapet", turrets: 2, tower: "spire" } as const;
    expect(variantAt(plan, 0).opts.merlonSpacing).toBe(3.0);
    expect(variantAt(plan, 0).opts.merlons).toBe(true);
    expect(variantAt(plan, 1).opts.merlonSpacing).toBe(6.0);
    expect(variantAt(plan, 1).opts.merlons).toBe(true);
    expect(variantAt(plan, 2).opts.merlons).toBe(false);
    for (const l of [0, 1, 2]) {
      expect(variantAt(plan, l).plan.tower).toBe("spire");
      expect(variantAt(plan, l).plan.turrets).toBe(2);
    }
    expect(variantAt(plan, 3).plan.turrets).toBe(1);
    expect(variantAt(plan, 3).plan.tower).toBe("spire");
    expect(variantAt(plan, 4).plan.tower).toBeNull();
    expect(variantAt(plan, 4).plan.turrets).toBe(1);
    expect(variantAt(plan, 5).plan.turrets).toBe(0);
  });

  it("the allowances are the design values", () => {
    expect(ROOF_ALLOWANCE).toEqual({ high: 60_000, medium: 36_000, low: 12_000 });
    expect(Object.isFrozen(ROOF_ALLOWANCE)).toBe(true);
  });
});

describe("roof set on a built city", () => {
  const maze = buildSyntheticMaze({ cols: 3, rows: 3, spacing: 60, seed: 1 });
  const inputs = (() => {
    const c = buildCity(maze, syntheticCity(maze), DETAIL).city!;
    return c.footprints.map((s) => ({ id: s.id, sub: s.sub, ring: s.ring, height: s.height }));
  })();

  it("Property 27: coarse and detail buffers are byte-equal on repeated builds", () => {
    for (const tier of ["high", "medium", "low"] as const) {
      const a = buildRoofSet(inputs, maze.seed, DETAIL, tier);
      const b = buildRoofSet(inputs, maze.seed, DETAIL, tier);
      for (const k of ["coarse", "detail"] as const) {
        expect(Array.from(a[k].positions)).toEqual(Array.from(b[k].positions));
        expect(Array.from(a[k].indices)).toEqual(Array.from(b[k].indices));
        expect(Array.from(a[k].colors)).toEqual(Array.from(b[k].colors));
      }
    }
  });

  it("every vertex carries uv, bid and edge, and bid is a building index", () => {
    const s = buildRoofSet(inputs, maze.seed, DETAIL, "high");
    for (const b of [s.coarse, s.detail]) {
      const n = b.positions.length / 3;
      expect(b.uv.length).toBe(n * 2);
      expect(b.bid.length).toBe(n);
      expect(b.edge.length).toBe(n);
      for (const id of b.bid) expect(id).toBeLessThan(inputs.length);
    }
    expect(s.stats.coarseTriangles + s.stats.detailTriangles).toBeLessThanOrEqual(ROOF_ALLOWANCE.high);
  });
});

describe("real Gaslamp roofs per tier", () => {
  it(gaslampName("measured roof triangles and CPU build time per tier"), () => {
    if (!gaslampMaze) return;
    const c = buildCity(gaslampMaze, gaslampCity(gaslampMaze), DETAIL).city!;
    const inputsG = c.footprints.map((s) => ({ id: s.id, sub: s.sub, ring: s.ring, height: s.height }));
    for (const tier of ["high", "medium", "low"] as const) {
      const t0 = performance.now();
      const set = buildRoofSet(inputsG, gaslampMaze.seed, DETAIL, tier);
      const ms = performance.now() - t0;
      const { coarseTriangles: cT, detailTriangles: dT, allowance, fits } = set.stats;
      console.log(`ROOF-TRIM ${tier}: ${inputsG.length} buildings, coarse ${cT}, detail ${dT}, total ${cT + dT} of ${allowance}, fits ${fits}, ${ms.toFixed(0)} ms`);
      expect(fits).toBe(true);
      expect(cT + dT).toBeLessThanOrEqual(allowance);
      if (tier !== "low") expect(cT).toBeLessThanOrEqual(Math.floor(allowance * 0.4));
    }
  });
});
