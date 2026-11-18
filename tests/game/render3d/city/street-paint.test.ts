// Task 7.5 (P1): dashes and crosswalks keep clear of bones. Pure placement functions (properties are 7.6 and 7.7).
// **Validates: Requirements 24.1, 24.4**
import { describe, expect, it } from "vitest";
import {
  alignedDashRanges, BONE_HALF_M, CROSSWALK_CLEARANCE_M, CROSSWALK_FROM_M, crosswalkWindow, DASH_CLEARANCE_M,
  DASH_LENGTH_M, dashRanges, MIN_DASH_M, PICKUP_CLEARANCE_GAP_M,
} from "../../../../game/render3d/city/street-paint";
import { TREAT_WIDTH_M } from "../../../../game/render3d/readability";
import { buildStreets } from "../../../../game/render3d/streets";
import { DetailClass } from "../../../../game/render3d/city/strip";
import { treatDistances } from "../../../../maze/treats";

describe("street paint clearance constants", () => {
  it("BONE_HALF_M is half the bone width and the clearances follow the design", () => {
    expect(BONE_HALF_M).toBe(TREAT_WIDTH_M / 2);
    expect(PICKUP_CLEARANCE_GAP_M).toBe(0.7);
    expect(DASH_CLEARANCE_M).toBeCloseTo(4.0, 9);
    expect(CROSSWALK_CLEARANCE_M).toBeCloseTo(3.0, 9);
  });
});

describe("alignedDashRanges", () => {
  it("puts one centred 4 m dash in each 12 m gap between bones", () => {
    const arcs = treatDistances(60, 12);
    const r = alignedDashRanges(60, arcs);
    expect(r.length).toBeGreaterThan(0);
    for (const [a, b] of r) {
      expect(b - a).toBeLessThanOrEqual(DASH_LENGTH_M);
      expect(b - a).toBeGreaterThanOrEqual(MIN_DASH_M);
      for (const t of arcs) expect(a >= t + DASH_CLEARANCE_M - 1e-9 || b <= t - DASH_CLEARANCE_M + 1e-9).toBe(true);
    }
  });

  it("keeps the old dashes on a stretch without bones", () => {
    expect(alignedDashRanges(60, [])).toEqual(dashRanges(60));
  });

  it("drops a gap shorter than MIN_DASH_M", () => {
    // Bones 9 m apart leave 1 m between the clearances.
    expect(alignedDashRanges(9, [0, 9])).toEqual([]);
  });
});

describe("crosswalkWindow", () => {
  it("returns 10 m when no bone is near and slides past a bone on the stripe", () => {
    expect(crosswalkWindow(100, [])).toBe(CROSSWALK_FROM_M);
    expect(crosswalkWindow(100, [11])).toBe(14);
    expect(crosswalkWindow(100, [30])).toBe(CROSSWALK_FROM_M);
  });

  it("is null when the arm is too short for a clear window", () => {
    expect(crosswalkWindow(13, [11])).toBeNull();
  });
});

describe("buildStreets with treats", () => {
  const corridor = { id: "c", length: 100, from: 1, to: 2, polyline: [[0, 0], [100, 0]] as [number, number][] };
  const stub = (id: number) => ({ id: `s${id}`, length: 50, from: id, to: id + 10, polyline: [[0, 0], [0, 50 * (id % 2 ? 1 : -1)]] as [number, number][] });

  it("a corridor with bones keeps MARKING quads and none is within the clearance of a bone", () => {
    const treats = treatDistances(100, 12).map((distance) => ({ corridorId: "c", distance }));
    const g = buildStreets([corridor], treats);
    let marking = 0;
    for (let i = 0; i < g.detail.classes.length; i++) if (g.detail.classes[i] === DetailClass.MARKING) marking++;
    expect(marking).toBeGreaterThan(0);
    const xs: number[] = [];
    for (let i = 0; i < g.detail.classes.length; i++) if (g.detail.classes[i] === DetailClass.MARKING) xs.push(g.detail.positions[i * 3]!);
    for (const t of treats) for (const x of xs) expect(Math.abs(x - t.distance)).toBeGreaterThanOrEqual(DASH_CLEARANCE_M - 1e-6);
  });

  it("is deterministic", () => {
    const treats = treatDistances(100, 12).map((distance) => ({ corridorId: "c", distance }));
    const a = buildStreets([corridor, stub(2)], treats);
    const b = buildStreets([corridor, stub(2)], treats);
    expect(Array.from(a.detail.positions)).toEqual(Array.from(b.detail.positions));
  });
});
