import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { buildWalls } from "../../../../game/render3d/city/facade";
import {
  BAY_WIDTH,
  FLOOR_HEIGHT,
  MAX_WINDOWS,
  WINDOW_BLOOM_GAIN,
  buildWindowTable,
  createWindowTable,
  segmentGrid,
  windowAttribute,
  windowLitAtTable,
} from "../../../../game/render3d/city/windows";
import type { SegmentInfo } from "../../../../game/render3d/city/windows";
import { createCityWallMaterial } from "../../../../game/render3d/materials";
import { CITY_WALL_FRAGMENT_SHADER, CITY_WALL_VERTEX_SHADER } from "../../../../game/render3d/window-texture";

const seg = (buildingId: number, length: number, height = 15, area = 400): SegmentInfo => ({
  buildingId,
  length,
  height,
  area,
});

describe("window table", () => {
  it("uses 4.5 m bays and 5 m floors, and a segment under one bay has no windows", () => {
    expect(BAY_WIDTH).toBe(4.5);
    expect(FLOOR_HEIGHT).toBe(5);
    expect(segmentGrid(seg(1, 4.4))).toEqual({ bays: 0, floors: 0 });
    expect(segmentGrid(seg(1, 9, 10))).toEqual({ bays: 2, floors: 2 });
  });

  it("lit windows carry a brightness byte in 128..255 that varies per window", () => {
    const t = buildWindowTable([seg(1, 60, 36, 900)], 4);
    const lit = Array.from(t.flags).filter((f) => f > 0);
    expect(lit.length).toBe(t.litCount);
    expect(Math.min(...lit)).toBeGreaterThanOrEqual(128);
    expect(new Set(lit).size).toBeGreaterThan(10);
  });

  it("lights between 15% and 20% of a building's windows", () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 1e6 }), fc.integer({ min: 1, max: 50 }), (seed, id) => {
        const segs = [seg(id, 20), seg(id, 14), seg(id, 20), seg(id, 14)];
        const t = buildWindowTable(segs, seed);
        const share = t.litCount / t.windowCount;
        return share >= 0.15 - 1e-9 && share < 0.2 + 1e-9;
      }),
      { numRuns: 50 },
    );
  });

  it("lights nothing under 40 m² and is deterministic", () => {
    const small = buildWindowTable([seg(1, 20, 15, 39)], 5);
    expect(small.litCount).toBe(0);
    expect(small.windowCount).toBeGreaterThan(0);
    const a = buildWindowTable([seg(1, 20), seg(2, 12)], 9);
    const b = buildWindowTable([seg(1, 20), seg(2, 12)], 9);
    expect(Array.from(a.flags)).toEqual(Array.from(b.flags));
    expect(Array.from(a.segments)).toEqual(Array.from(b.segments));
  });

  it("caps the table at 1M windows and leaves later segments dark", () => {
    const segs = [seg(1, 2000, 3000), seg(2, 20)];
    const t = buildWindowTable(segs, 1);
    expect(t.windowCount).toBeLessThanOrEqual(MAX_WINDOWS);
    expect(t.width * t.height).toBeLessThanOrEqual(MAX_WINDOWS);
    expect(t.segments[0]).toBe(0);
  });

  it("creates no table at the Low tier and a table at Medium and High", () => {
    const segs = [seg(1, 20)];
    expect(createWindowTable("low", segs, 3)).toBeNull();
    expect(createWindowTable("medium", segs, 3)).not.toBeNull();
    expect(createWindowTable("high", segs, 3)).not.toBeNull();
    expect(Array.from(windowAttribute(null, new Uint32Array([0, 0])))).toEqual([0, 0, 0, 0, 0, 0]);
  });

  it("wall vertices carry the window entry of their segment and the lookup matches the table", () => {
    const ring: [number, number][] = [[0, 0], [20, 0], [20, 20], [0, 20]];
    const w = buildWalls([{ id: 4, sub: 0, ring, height: 15 }], 2, 2);
    const table = buildWindowTable(w.windowSegments, 2);
    const aWin = windowAttribute(table, w.vertexSegment);
    expect(aWin.length).toBe((w.positions.length / 3) * 3);
    let litSeen = 0;
    for (let v = 0; v < w.vertexSegment.length; v++) {
      const win: [number, number, number] = [aWin[v * 3] as number, aWin[v * 3 + 1] as number, aWin[v * 3 + 2] as number];
      expect(win[1]).toBe(4);
      expect(win[2]).toBe(3);
    }
    for (let bay = 0; bay < 4; bay++) {
      for (let f = 0; f < 3; f++) {
        if (windowLitAtTable(table, [0, 4, 3], bay * 4.5 + 2.25, f * 5 + 2.5)) litSeen++;
      }
    }
    expect(litSeen).toBeGreaterThan(0);
    expect(windowLitAtTable(table, [0, 4, 3], 25, 1)).toBe(false);
  });
});

describe("city wall shader and material", () => {
  it("reads the table with texelFetch and scales bloom by WINDOW_BLOOM_GAIN", () => {
    expect(WINDOW_BLOOM_GAIN).toBe(0.5);
    expect(CITY_WALL_VERTEX_SHADER).toContain("attribute vec3 aWin;");
    expect(CITY_WALL_FRAGMENT_SHADER).toContain("texelFetch(uLitTable");
    expect(CITY_WALL_FRAGMENT_SHADER).toContain("uWindowLit * 0.50");
    expect(CITY_WALL_FRAGMENT_SHADER).toContain("#include <tonemapping_fragment>");
    expect(CITY_WALL_FRAGMENT_SHADER).toContain("#include <colorspace_fragment>");
  });

  it("draws arched windows: a lower rectangle and an upper half-ellipse", () => {
    expect(CITY_WALL_FRAGMENT_SHADER).toContain("archSpringY");
    expect(CITY_WALL_FRAGMENT_SHADER).toContain("dot(archP, archP) < 1.0");
    expect(CITY_WALL_FRAGMENT_SHADER).toContain("bool inWindow = inRect || inArch;");
    // the arch spring line sits at 55% of the 0.25..0.75 window band
    expect(CITY_WALL_FRAGMENT_SHADER).toContain("0.25 + 0.55 * 0.5");
  });

  it("lit-window table is deterministic (pinned checksum; pre-10.1 fix: was lit 26, all 90, sum 1281; before task 5.5: lit 52, all 200, sum 5378)", () => {
    const t = buildWindowTable([seg(1, 20), seg(2, 12), seg(3, 30, 24, 900)], 9);
    let sum = 0;
    t.flags.forEach((f, i) => {
      sum = (sum + (f ? i + 1 : 0)) % 1000003;
    });
    expect({ lit: t.litCount, all: t.windowCount, sum }).toEqual({ lit: 7, all: 42, sum: 140 });
  });

  it("Low tier material has no texture and no table define; other tiers have both", () => {
    const low = createCityWallMaterial(null);
    expect(low.uniforms.uLitTable).toBeUndefined();
    expect(low.defines).not.toHaveProperty("USE_WINDOW_TABLE");
    const high = createCityWallMaterial(buildWindowTable([seg(1, 20)], 1));
    expect(high.uniforms.uLitTable).toBeDefined();
    expect(high.defines).toHaveProperty("USE_WINDOW_TABLE");
    expect(high.uniforms.uBloomOnly!.value).toBe(0);
    low.dispose();
    high.dispose();
  });
});
