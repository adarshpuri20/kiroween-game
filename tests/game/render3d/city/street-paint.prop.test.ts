// Task 7.6 (P1, Property 22): dashes keep clear of bones, in the pure placement and in the built streets.
// **Validates: Requirements 24.1, 24.2**
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  alignedDashRanges, CROSSWALK_CLEARANCE_M, CROSSWALK_FROM_M, CROSSWALK_TO_M, crosswalkWindow, DASH_CLEARANCE_M,
  DASH_LENGTH_M, dashRanges, MIN_DASH_M,
} from "../../../../game/render3d/city/street-paint";
import { DetailClass } from "../../../../game/render3d/city/strip";
import { buildSceneData } from "../../../../game/render3d/scene-data";
import { treatDistances } from "../../../../maze/treats";
import { gaslampAvailable, gaslampMaze, gaslampName } from "../../../support/gaslamp";
import { generatedMazeArb } from "../../../support/generated-mazes";
import { minQuadDistance } from "../../../support/paint-clearance";
import { propConfig } from "../../../support/prop-config";

const NAME = "Feature: characters-feel-world, Property 22: dashes keep clear of bones";
const EPS = 1e-9;

describe("Property 22 (pure): alignedDashRanges keeps clear of bones", () => {
  it("ranges are ordered, inside the corridor, sized, and 4 m from every bone", () => {
    fc.assert(
      fc.property(fc.double({ min: 1, max: 250, noNaN: true }), (length) => {
        const arcs = treatDistances(length, 12);
        const r = alignedDashRanges(length, arcs);
        let prevEnd = -Infinity;
        for (const [a, b] of r) {
          expect(a).toBeGreaterThanOrEqual(prevEnd - EPS);
          expect(a).toBeGreaterThanOrEqual(-EPS);
          expect(b).toBeLessThanOrEqual(length + EPS);
          expect(b - a).toBeGreaterThanOrEqual(MIN_DASH_M - EPS);
          expect(b - a).toBeLessThanOrEqual(DASH_LENGTH_M + EPS);
          const mid = (a + b) / 2;
          for (const t of arcs) expect(Math.abs(mid - t)).toBeGreaterThanOrEqual(DASH_CLEARANCE_M - EPS);
          prevEnd = b;
        }
      }),
      propConfig(NAME),
    );
  });

  it("with no bones the result equals dashRanges", () => {
    fc.assert(
      fc.property(fc.double({ min: 1, max: 250, noNaN: true }), (length) => {
        expect(alignedDashRanges(length, [])).toEqual(dashRanges(length));
      }),
      propConfig(NAME),
    );
  });
});

describe("Property 22 (built streets): lane paint is 3 m from every bone", () => {
  it(gaslampName("Gaslamp preset"), () => {
    if (!gaslampAvailable || !gaslampMaze) return;
    const d = buildSceneData(gaslampMaze);
    const pts = d.treats.map((t) => ({ x: t.x, z: t.z }));
    expect(pts.length).toBeGreaterThan(0);
    expect(minQuadDistance(d.streets.detail, DetailClass.MARKING, pts)).toBeGreaterThanOrEqual(CROSSWALK_CLEARANCE_M - EPS);
  });

  it("generated mazes, straight and curved corridors", () => {
    fc.assert(
      fc.property(generatedMazeArb, (maze) => {
        const d = buildSceneData(maze);
        const pts = d.treats.map((t) => ({ x: t.x, z: t.z }));
        expect(minQuadDistance(d.streets.detail, DetailClass.MARKING, pts)).toBeGreaterThanOrEqual(CROSSWALK_CLEARANCE_M - EPS);
      }),
      propConfig(NAME),
    );
  });
});

// Task 7.7 (P1, Property 23): crosswalks keep clear of bones, in the pure window search and in the built streets.
// **Validates: Requirements 24.1, 24.2**
const NAME_23 = "Feature: characters-feel-world, Property 23: crosswalks keep clear of bones";
const CW_WIDTH = CROSSWALK_TO_M - CROSSWALK_FROM_M;
const windowClear = (s0: number, arcs: readonly number[]): boolean =>
  arcs.every((t) => s0 >= t + CROSSWALK_CLEARANCE_M - EPS || s0 + CW_WIDTH <= t - CROSSWALK_CLEARANCE_M + EPS);

describe("Property 23 (pure): crosswalkWindow keeps clear of bones", () => {
  it("a window starts at or after CROSSWALK_FROM_M, fits the arm and is 3 m from every bone; null only when none fits", () => {
    fc.assert(
      fc.property(fc.double({ min: 12, max: 250, noNaN: true }), (length) => {
        const arcs = treatDistances(length, 12);
        const s0 = crosswalkWindow(length, arcs);
        if (s0 !== null) {
          expect(s0).toBeGreaterThanOrEqual(CROSSWALK_FROM_M - EPS);
          expect(s0 + CW_WIDTH).toBeLessThanOrEqual(length + EPS);
          expect(windowClear(s0, arcs)).toBe(true);
          return;
        }
        // Null: no clear start (the arm start or just past a bone) leaves room on the arm.
        const candidates = [CROSSWALK_FROM_M, ...arcs.map((t) => t + CROSSWALK_CLEARANCE_M)];
        for (const c of candidates) {
          if (c >= CROSSWALK_FROM_M && windowClear(c, arcs)) expect(c + CW_WIDTH).toBeGreaterThan(length - EPS);
        }
      }),
      propConfig(NAME_23),
    );
  });

  it("a later start is honoured and never moves the window earlier", () => {
    fc.assert(
      fc.property(fc.double({ min: 12, max: 250, noNaN: true }), fc.double({ min: 10, max: 22, noNaN: true }), (length, from) => {
        const arcs = treatDistances(length, 12);
        const s0 = crosswalkWindow(length, arcs, from);
        if (s0 === null) return;
        expect(s0).toBeGreaterThanOrEqual(from - EPS);
        expect(windowClear(s0, arcs)).toBe(true);
      }),
      propConfig(NAME_23),
    );
  });
});

describe("Property 23 (built streets): crosswalk paint is 3 m from every bone", () => {
  it(gaslampName("Gaslamp preset"), () => {
    if (!gaslampAvailable || !gaslampMaze) return;
    const d = buildSceneData(gaslampMaze);
    const pts = d.treats.map((t) => ({ x: t.x, z: t.z }));
    expect(pts.length).toBeGreaterThan(0);
    expect(minQuadDistance(d.streets.detail, DetailClass.CROSSWALK, pts)).toBeGreaterThanOrEqual(CROSSWALK_CLEARANCE_M - EPS);
  });

  it("generated mazes, straight and curved corridors", () => {
    fc.assert(
      fc.property(generatedMazeArb, (maze) => {
        const d = buildSceneData(maze);
        const pts = d.treats.map((t) => ({ x: t.x, z: t.z }));
        expect(minQuadDistance(d.streets.detail, DetailClass.CROSSWALK, pts)).toBeGreaterThanOrEqual(CROSSWALK_CLEARANCE_M - EPS);
      }),
      propConfig(NAME_23),
    );
  });
});
