// Feature: visual-pipeline-characters, task 2.5: Baked_Lighting maths.
// **Validates: Requirements 6.7, 21.1, 21.2, 21.8**
import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  aoFactorGround,
  aoFactorWall,
  BAKE,
  bakeVertexColour,
  poolFalloff,
  POOL_TINT_LINEAR,
} from "../../../../game/render3d/baked/bake-lighting";
import { ASPHALT_3D, NIGHT_GROUND_COLOUR, SIDEWALK_3D } from "../../../../game/render3d/materials";
import { hexToLinear, renderedValue } from "../../../../game/render3d/pipeline/shading-model";

/** Lowest rendered luminance any environment surface may reach (visibility floor). */
const VISIBILITY_FLOOR = 0.01;

describe("bake maths anchors", () => {
  it("poolFalloff is 1 at the lamp and 0 at and beyond the radius", () => {
    expect(poolFalloff(0)).toBe(1);
    expect(poolFalloff(BAKE.POOL_RADIUS_M)).toBe(0);
    expect(poolFalloff(BAKE.POOL_RADIUS_M + 5)).toBe(0);
    expect(poolFalloff(7)).toBeCloseTo((1 - 0.25) ** 2, 10);
  });
  it("aoFactorGround is AO_MIN at a footprint edge and 1 at AO_RADIUS_M and beyond", () => {
    expect(aoFactorGround(0)).toBe(BAKE.AO_MIN);
    expect(aoFactorGround(BAKE.AO_RADIUS_M)).toBe(1);
    expect(aoFactorGround(100)).toBe(1);
    expect(aoFactorGround(Infinity)).toBe(1);
  });
  it("aoFactorWall is WALL_AO_MIN at the base and 1 at WALL_AO_HEIGHT_M and above", () => {
    expect(aoFactorWall(0)).toBe(BAKE.WALL_AO_MIN);
    expect(aoFactorWall(BAKE.WALL_AO_HEIGHT_M)).toBe(1);
    expect(aoFactorWall(50)).toBe(1);
  });
  it("bakeVertexColour adds the tint only inside the pool", () => {
    const a = hexToLinear(ASPHALT_3D);
    expect(bakeVertexColour(a, 1, Infinity)).toEqual([a[0], a[1], a[2]]);
    const lit = bakeVertexColour(a, 1, 0);
    expect(lit[0]).toBeCloseTo(a[0] + POOL_TINT_LINEAR[0] * BAKE.POOL_GAIN, 12);
  });
});

describe("POOL_GAIN tuning", () => {
  it.each([NIGHT_GROUND_COLOUR, SIDEWALK_3D, ASPHALT_3D])("renders %s at a lamp base within [band min, 0.06]", (hex) => {
    const c = bakeVertexColour(hexToLinear(hex), 1, 0);
    const lum = renderedValue(c, 1);
    expect(lum).toBeLessThanOrEqual(BAKE.BAKE_POOL_PEAK_LUM);
    expect(lum).toBeGreaterThanOrEqual(VISIBILITY_FLOOR);
  });
});

describe("Property 19: lamp light falls with distance, AO is bounded", () => {
  // Feature: visual-pipeline-characters, Property 19: Baked lamp light falls with distance and ambient occlusion is bounded
  // **Validates: Requirements 6.7, 21.1, 21.2, 21.8**
  const dist = fc.double({ min: 0, max: 40, noNaN: true });
  it("poolFalloff is in [0,1] and non-increasing with distance", () => {
    fc.assert(
      fc.property(dist, dist, (x, y) => {
        const [lo, hi] = x <= y ? [x, y] : [y, x];
        const a = poolFalloff(lo);
        const b = poolFalloff(hi);
        return a >= b - 1e-12 && a <= 1 && b >= 0;
      }),
      { numRuns: 200 },
    );
  });
  it("ground and wall AO stay in [min, 1] and do not decrease away from the occluder", () => {
    fc.assert(
      fc.property(dist, dist, (x, y) => {
        const [lo, hi] = x <= y ? [x, y] : [y, x];
        const g = [aoFactorGround(lo), aoFactorGround(hi)];
        const w = [aoFactorWall(lo), aoFactorWall(hi)];
        return (
          g[0]! <= g[1]! + 1e-12 && w[0]! <= w[1]! + 1e-12 &&
          g[0]! >= BAKE.AO_MIN && g[1]! <= 1 && w[0]! >= BAKE.WALL_AO_MIN && w[1]! <= 1
        );
      }),
      { numRuns: 200 },
    );
  });
  it("a vertex nearer a lamp is never darker than one farther away (same AO)", () => {
    const a = hexToLinear(ASPHALT_3D);
    fc.assert(
      fc.property(dist, dist, (x, y) => {
        const [lo, hi] = x <= y ? [x, y] : [y, x];
        const n = bakeVertexColour(a, 0.8, lo);
        const f = bakeVertexColour(a, 0.8, hi);
        return n.every((v, i) => v >= f[i]! - 1e-12);
      }),
      { numRuns: 200 },
    );
  });
});
