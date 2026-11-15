// visual-city-shape task 13.2: the bake's nearest-footprint distance uses polygon edges (0 inside).
// **Validates: Requirements 4.8, 10.1**
import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { createFootprintDistance } from "../../../../game/render3d/baked/bake-apply";
import { BAKE } from "../../../../game/render3d/baked/bake-lighting";
import type { Ring } from "../../../../game/render3d/city/ring";

// An L shape (concave): the notch is the square 10..20 x 10..20.
const L: Ring = [
  [0, 0],
  [20, 0],
  [20, 10],
  [10, 10],
  [10, 20],
  [0, 20],
];

describe("createFootprintDistance", () => {
  const dist = createFootprintDistance([L]);

  it("is 0 inside the polygon and on its boundary", () => {
    expect(dist(5, 5)).toBe(0);
    expect(dist(5, 15)).toBe(0);
    expect(dist(10, 10)).toBe(0);
  });

  it("measures to the nearest edge outside, including inside the concave notch", () => {
    expect(dist(25, 5)).toBeCloseTo(5, 10);
    expect(dist(15, 15)).toBeCloseTo(5, 10); // notch: 5 m from both inner edges
    expect(dist(13, 12)).toBeCloseTo(2, 10); // 2 m above the inner edge y = 10
  });

  it("is Infinity beyond the AO radius of every ring", () => {
    expect(dist(20 + BAKE.AO_RADIUS_M + 20, 5)).toBe(Infinity);
    expect(createFootprintDistance([])(1, 1)).toBe(Infinity);
  });

  it("a rectangle ring gives the same distance as the rectangle formula", () => {
    const rect = { x0: -4, x1: 9, z0: 2, z1: 7 };
    const d = createFootprintDistance([[[rect.x0, rect.z0], [rect.x1, rect.z0], [rect.x1, rect.z1], [rect.x0, rect.z1]]]);
    fc.assert(
      fc.property(fc.double({ min: -20, max: 25, noNaN: true }), fc.double({ min: -15, max: 22, noNaN: true }), (x, z) => {
        const expected = Math.hypot(Math.max(rect.x0 - x, 0, x - rect.x1), Math.max(rect.z0 - z, 0, z - rect.z1));
        // Beyond AO_RADIUS_M the bucket grid may answer Infinity or the exact value; within it the value is exact.
        if (expected <= BAKE.AO_RADIUS_M) expect(d(x, z)).toBeCloseTo(expected, 9);
      }),
      { numRuns: 200 },
    );
  });
});
