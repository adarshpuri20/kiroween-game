// Feature: render-3d, Property 10: Lamp and bat motion
// **Validates: Requirements 7.2, 7.6, 7.9, 7.10, 7.11, 7.12, 7.13, 14.3**
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { batAt, batAvoidsActors, batCount, BAT_COUNT } from "../../../game/render3d/bats";
import { fitCamera, projectToCanvas, TILT_DEG } from "../../../game/render3d/camera";
import { lampIntensity, lampPositions } from "../../../game/render3d/lamps";
import { starPoints } from "../../../game/render3d/stars";
import { RENDER_MARGIN } from "../../../game/render/extent";
import { gaslampAvailable, gaslampMaze, gaslampName } from "../../support/gaslamp";
import { propConfig } from "../../support/prop-config";

const seedArb = fc.integer({ min: 0, max: 2 ** 32 - 1 });
const tickArb = fc.integer({ min: 0, max: 1_000_000 });
const indexArb = fc.integer({ min: 0, max: 500 });
const extent = { minX: -300, minY: -200, maxX: 300, maxY: 200 };
const canvas = { width: 1280, height: 720 };

describe("Property 10: lamp and bat motion", () => {
  it("lampIntensity is pure and within [0.7, 1.0]", () => {
    fc.assert(
      fc.property(tickArb, indexArb, seedArb, (tick, index, seed) => {
        const a = lampIntensity(tick, index, seed, false);
        expect(a).toBe(lampIntensity(tick, index, seed, false));
        expect(a).toBeGreaterThanOrEqual(0.7);
        expect(a).toBeLessThanOrEqual(1.0);
      }),
      propConfig("lamp range"),
    );
  });

  it("lampIntensity is constant when Reduce_Motion is on", () => {
    fc.assert(
      fc.property(tickArb, tickArb, indexArb, seedArb, (t1, t2, index, seed) => {
        expect(lampIntensity(t1, index, seed, true)).toBe(lampIntensity(t2, index, seed, true));
      }),
      propConfig("lamp reduce motion"),
    );
  });

  it("lampIntensity reaches both halves of the range (signed noise)", () => {
    let lo = Infinity;
    let hi = -Infinity;
    for (let tick = 0; tick < 20000; tick++) {
      const v = lampIntensity(tick, 3, 42, false);
      lo = Math.min(lo, v);
      hi = Math.max(hi, v);
    }
    expect(lo).toBeLessThan(0.75);
    expect(hi).toBeGreaterThan(0.95);
  });

  it("batCount is 0 with Reduce_Motion on and at most 6 otherwise", () => {
    expect(batCount(true)).toBe(0);
    expect(batCount(false)).toBe(BAT_COUNT);
    expect(BAT_COUNT).toBeLessThanOrEqual(6);
  });

  it("bats stay above 30 m, have wingspan at most 3 m, and are deterministic", () => {
    fc.assert(
      fc.property(seedArb, fc.integer({ min: 0, max: 5 }), tickArb, (seed, i, tick) => {
        const bat = batAt(seed, i, tick, extent);
        expect(bat.y).toBeGreaterThan(30);
        expect(bat.wingspan).toBeLessThanOrEqual(3);
        expect(batAt(seed, i, tick, extent)).toEqual(bat);
      }),
      propConfig("bat bounds"),
    );
  });

  it("a bat is hidden when its projection is within two actor radii of an actor", () => {
    const pose = fitCamera(extent, canvas, RENDER_MARGIN, TILT_DEG);
    fc.assert(
      fc.property(seedArb, fc.integer({ min: 0, max: 5 }), tickArb, (seed, i, tick) => {
        const bat = batAt(seed, i, tick, extent);
        const p = projectToCanvas(pose, canvas, bat);
        if (p === null) return;
        // An actor on the ground straight below the bat's view ray is near it on screen only by chance;
        // use the bat position itself as the actor to force a zero-distance overlap.
        expect(batAvoidsActors(pose, canvas, bat, [bat], 10)).toBe(false);
        expect(batAvoidsActors(pose, canvas, bat, [], 10)).toBe(true);
      }),
      propConfig("bat avoids actors"),
    );
  });
});

describe("lamps and stars", () => {
  it.skipIf(!gaslampAvailable)(gaslampName("one lamp per junction on the Gaslamp preset"), () => {
    if (gaslampMaze === null) return;
    const maze = gaslampMaze;
    const lamps = lampPositions(maze);
    expect(lamps.length).toBe(maze.junctions.length);
    lamps.forEach((p, k) => {
      const j = maze.junctions[k]!;
      expect(p.x).toBe(j.x);
      expect(p.z).toBe(-j.y);
    });
  });

  it("starPoints is deterministic, sized, and on the upper hemisphere", () => {
    const a = starPoints(7, 200);
    expect(a).toEqual(starPoints(7, 200));
    expect(a).not.toEqual(starPoints(8, 200));
    expect(a.length).toBe(600);
    for (let i = 0; i < 200; i++) {
      expect(a[i * 3 + 1]!).toBeGreaterThanOrEqual(0);
      expect(Math.hypot(a[i * 3]!, a[i * 3 + 1]!, a[i * 3 + 2]!)).toBeCloseTo(400, 2);
    }
  });
});
