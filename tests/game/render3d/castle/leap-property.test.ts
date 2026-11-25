// characters-feel-world task 2.6, Property 11 (Requirements 19.3, 19.5): leapPosition continuity, endpoints and apex.
// **Validates: Requirements 19.3, 19.5**
//
// Orchestrator decision 2026-11-24 ("peak above the castle"): y is one parabola through start, apex and end.
// P = max(peakY, start.y, end.y), a = sqrt(P - start.y), b = sqrt(P - end.y), t* = a / (a + b), k = (a + b)^2,
// y(t) = P - k (t - t*)^2. So max y = P exactly, at t*.
//  - step bound: |dy/dt| <= 2 (a + b) max(a, b) at the ends. Inputs for the 2 m rule: horizontal span <= 4 m per axis,
//    heights in [0, 6], rise above the higher end <= 2, so P - y <= 8, a, b <= 2.83, |dy/dt| <= 32 and a 0.05 step moves
//    at most 1.6 m vertically and 0.05 * 4 * sqrt(2) = 0.29 m horizontally: below 2 m.
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { propConfig } from "../../../support/prop-config";
import { castlePlacement, CASTLE_Y_M, LEAP_HOP_M } from "../../../../game/render3d/castle/castle-placement";
import { leapPosition } from "../../../../game/render3d/castle/leap-arc";
import { pointInRing } from "../../../../game/render3d/city/ring";
import { buildScene } from "../../../../game/render3d/scene";
import { toScene } from "../../../../game/render3d/world";
import { gaslampAvailable, gaslampMaze, gaslampName } from "../../../support/gaslamp";
import { gaslampCity } from "../../../support/gaslamp-city";

const PROP = "Feature: characters-feel-world, Property 11: leapPosition continuity and endpoints";
const num = (min: number, max: number) => fc.double({ min, max, noNaN: true, noDefaultInfinity: true });
type V = { x: number; y: number; z: number };
const dist = (a: V, b: V) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

// General inputs for endpoints and the apex.
const wide = fc
  .record({ sx: num(-400, 400), sy: num(0, 150), sz: num(-400, 400), ex: num(-400, 400), ey: num(0, 150), ez: num(-400, 400), up: num(0, 100) })
  .map((r) => ({
    start: { x: r.sx, y: r.sy, z: r.sz }, end: { x: r.ex, y: r.ey, z: r.ez }, peak: Math.max(r.sy, r.ey) + r.up,
  }));
// Small inputs for the 2 m step rule.
const small = fc
  .record({ sx: num(0, 4), sy: num(0, 6), sz: num(0, 4), ex: num(0, 4), ey: num(0, 6), ez: num(0, 4), up: num(0, 2) })
  .map((r) => ({
    start: { x: r.sx, y: r.sy, z: r.sz }, end: { x: r.ex, y: r.ey, z: r.ez }, peak: Math.max(r.sy, r.ey) + r.up,
  }));

describe("Property 11: leapPosition", () => {
  it("endpoints are exact and max y equals P = max(peak, start.y, end.y), reached at t*", () => {
    fc.assert(
      fc.property(wide, ({ start, end, peak }) => {
        const a = leapPosition(start, end, peak, 0);
        const b = leapPosition(start, end, peak, 1);
        expect(a.x === start.x && a.y === start.y && a.z === start.z).toBe(true); // === treats -0 as 0
        expect(Math.abs(b.x - end.x)).toBeLessThanOrEqual(1e-9);
        expect(Math.abs(b.z - end.z)).toBeLessThanOrEqual(1e-9);
        expect(Math.abs(b.y - end.y)).toBeLessThanOrEqual(1e-9);
        const P = Math.max(peak, start.y, end.y);
        const ua = Math.sqrt(P - start.y);
        const vb = Math.sqrt(P - end.y);
        const ts = ua + vb === 0 ? 0.5 : ua / (ua + vb);
        expect(Math.abs(leapPosition(start, end, peak, ts).y - P)).toBeLessThanOrEqual(1e-6);
        let max = -Infinity;
        for (let k = 0; k <= 400; k++) max = Math.max(max, leapPosition(start, end, peak, k / 400).y);
        expect(max).toBeLessThanOrEqual(P + 1e-6);
        // Just inside the ends the curve is already at the endpoint height (no jump).
        expect(Math.abs(leapPosition(start, end, peak, 1e-12).y - start.y)).toBeLessThanOrEqual(1e-6);
        expect(Math.abs(leapPosition(start, end, peak, 1 - 1e-12).y - end.y)).toBeLessThanOrEqual(1e-6);
      }),
      propConfig(PROP),
    );
  });

  it("consecutive results are at most 2 m apart for t steps of at most 0.05 (bounded inputs)", () => {
    fc.assert(
      fc.property(small, num(0.001, 0.05), ({ start, end, peak }, dt) => {
        let prev = leapPosition(start, end, peak, 0);
        for (let t = dt; ; t += dt) {
          const cur = leapPosition(start, end, peak, Math.min(1, t));
          expect(dist(prev, cur)).toBeLessThanOrEqual(2);
          prev = cur;
          if (t >= 1) break;
        }
      }),
      propConfig(PROP),
    );
  });

  it(gaslampName("Gaslamp: the leap arc's max y exceeds the castle y (peak above the castle, then a dive)"), () => {
    if (!gaslampAvailable || !gaslampMaze) return;
    const { position, denEntryScene, leapHeight } = buildScene(gaslampMaze).castle.placement;
    expect(position.y).toBe(CASTLE_Y_M);
    expect(leapHeight).toBe(CASTLE_Y_M + LEAP_HOP_M);
    let max = -Infinity;
    let at = 0;
    for (let k = 0; k <= 1000; k++) {
      const y = leapPosition(position, denEntryScene, leapHeight, k / 1000).y;
      if (y > max) { max = y; at = k / 1000; }
    }
    const ua = Math.sqrt(leapHeight - position.y);
    const vb = Math.sqrt(leapHeight - denEntryScene.y);
    console.log(`GASLAMP leap: castle y ${position.y}, peakY ${leapHeight}, arc max y ${max} at t ${at}, t* ${ua / (ua + vb)}`);
    expect(max).toBeGreaterThan(position.y);
    expect(Math.abs(leapPosition(position, denEntryScene, leapHeight, ua / (ua + vb)).y - leapHeight)).toBeLessThanOrEqual(1e-6);
    expect(max).toBeLessThanOrEqual(leapHeight + 1e-9);
    expect(castlePlacement(gaslampMaze, buildScene(gaslampMaze).slabBox, 7).leapHeight).toBe(leapHeight);
  });

  // Requirement 19.5: the leap clears every roof (wall height plus roof rise). Gate H (task 2.11): the return flight is no
  // longer report-only; its 5 m clearance for every junction start is asserted in `return-arc.test.ts` (rise-first profile).
  // This test flies the plain-`leapPosition` return as a historical comparison and only asserts the leap.
  it(gaslampName("Gaslamp: the leap clears every roof; plain-linear return clearance is reported (sampled every 2 m)"), () => {
    if (!gaslampAvailable || !gaslampMaze) return;
    const h = buildScene(gaslampMaze, gaslampCity(gaslampMaze));
    const { position, denEntryScene, leapHeight } = h.castle.placement;
    const city = h.data.city;
    if (!city) throw new Error("Gaslamp scene has no city");
    const tops = city.footprints.map((f, i) => f.height + (city.roofRises[i] ?? 0));
    const rings = city.footprintRings;
    const worst = { leap: Infinity, back: Infinity };
    const run = (from: V, to: V, key: "leap" | "back") => {
      const n = Math.ceil(Math.hypot(to.x - from.x, to.z - from.z) / 2);
      for (let k = 0; k <= n; k++) {
        const p = leapPosition(from, to, leapHeight, k / n);
        for (let i = 0; i < rings.length; i++) {
          if (!pointInRing([p.x, p.z], rings[i]!)) continue;
          worst[key] = Math.min(worst[key], p.y - tops[i]!);
        }
      }
    };
    run(position, denEntryScene, "leap");
    run(denEntryScene, position, "back");
    // The leap crosses no building (the castle is off-slab and the den is on the rim), so also fly the return from every
    // 5th junction (a catch can happen anywhere) to make the roof check non-vacuous.
    let fromJunctions = Infinity;
    let flights = 0;
    for (let j = 0; j < gaslampMaze.junctions.length; j += 5) {
      const jn = gaslampMaze.junctions[j]!;
      const s = toScene(jn.x, jn.y);
      const before = worst.back;
      worst.back = Infinity;
      run(s, position, "back");
      fromJunctions = Math.min(fromJunctions, worst.back);
      worst.back = Math.min(before, worst.back);
      flights++;
    }
    console.log(`GASLAMP roof clearance (m): leap ${worst.leap}, return ${worst.back}, from ${flights} junctions ${fromJunctions}, rings ${rings.length}`);
    // Req 19.5 covers only the Leap_Arc (castle to Den_Entry): asserted.
    expect(worst.leap).toBeGreaterThanOrEqual(0);
    // The linear-x,z return (old behaviour) is logged above for comparison; the real return is asserted in return-arc.test.ts.
    expect(fromJunctions).toBeLessThan(Infinity); // the check is not vacuous: some flight passes over a roof
  });
});
