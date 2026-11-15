import fc from "fast-check";
import { describe, expect, it } from "vitest";
import * as heights from "../../../../game/render3d/city/heights";
import { streetTargets } from "../../../../game/render3d/city/heights";
import {
  MAX_HEIGHT, MAX_TOTAL_HEIGHT, SPIRE_MAX_RISE_M, clampHeight,
} from "../../../../game/render3d/city/max-height";
import { LEVEL_HEIGHT_M, rawHeight } from "../../../../game/render3d/city/loader";
import { propConfig } from "../../../support/prop-config";

const maze = {
  junctions: [{ id: 0, x: -100, y: 0 }, { id: 1, x: 100, y: 0 }],
  corridors: [{ id: "c0", from: 0, to: 1, length: 200, polyline: [[-100, 0], [100, 0]] as [number, number][] }],
};

describe("height constants and street targets", () => {
  it("MAX_HEIGHT is 45, the spire rise is 14 and the total is 59", () => {
    expect(MAX_HEIGHT).toBe(45);
    expect(SPIRE_MAX_RISE_M).toBe(14);
    expect(MAX_TOTAL_HEIGHT).toBe(59);
  });

  it("the view-direction cap code is gone", () => {
    for (const name of ["buildingCaps", "capPosesFor", "capPoses", "scaledHeights", "CAP_VIEWPORTS"]) {
      expect(Object.keys(heights), name).not.toContain(name);
    }
  });

  it("samples the centreline every 3 m plus junctions", () => {
    const t = streetTargets(maze);
    expect(t.length).toBe(2 + 68);
    expect(t.every((p) => p[1] === 0 || Object.is(p[1], -0))).toBe(true);
  });
});

describe("Property 7: building heights follow the tag, the seed and the limit", () => {
  // Feature: visual-gothic-tracking, Property 7: Building heights follow the tag, the seed and the limit
  // **Validates: Requirements 3.1, 3.2, 3.3, 3.5, 3.6**
  it("tag height, then levels x 3.5, then seeded 12 to 36; clamp at 45; repeatable", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 0x7fffffff }),
        fc.integer({ min: 0, max: 5000 }),
        fc.integer({ min: 1, max: 80 }),
        fc.integer({ min: 1, max: 120 }),
        (seed, index, levels, tag) => {
          expect(rawHeight({ height: tag, levels }, seed, index)).toBe(tag);
          expect(rawHeight({ levels }, seed, index)).toBe(levels * LEVEL_HEIGHT_M);
          const s = rawHeight({}, seed, index);
          expect(Number.isInteger(s)).toBe(true);
          expect(s).toBeGreaterThanOrEqual(12);
          expect(s).toBeLessThanOrEqual(36);
          expect(rawHeight({}, seed, index)).toBe(s);
          expect(clampHeight(s)).toBe(s);
          expect(clampHeight(tag)).toBe(Math.min(tag, MAX_HEIGHT));
          expect(clampHeight(tag)).toBeLessThanOrEqual(MAX_HEIGHT);
        },
      ),
      propConfig("heights follow the tag"),
    );
  });

  it("the seeded range reaches both ends over many indices", () => {
    const seen = new Set<number>();
    for (let i = 0; i < 4000; i++) seen.add(rawHeight({}, 7, i));
    expect(Math.min(...seen)).toBe(12);
    expect(Math.max(...seen)).toBe(36);
  });
});

describe("Property 8: height order is kept below the limit", () => {
  // Feature: visual-gothic-tracking, Property 8: Height order is kept below the limit
  // **Validates: Requirements 3.4**
  it("clampHeight is monotone and the identity below MAX_HEIGHT", () => {
    fc.assert(
      fc.property(fc.double({ min: 0, max: 200, noNaN: true }), fc.double({ min: 0, max: 200, noNaN: true }), (a, b) => {
        if (a <= b) expect(clampHeight(a)).toBeLessThanOrEqual(clampHeight(b));
        if (a < MAX_HEIGHT && b < MAX_HEIGHT && a < b) expect(clampHeight(a)).toBeLessThan(clampHeight(b));
        if (a <= MAX_HEIGHT) expect(clampHeight(a)).toBe(a);
      }),
      propConfig("height order"),
    );
  });
});
