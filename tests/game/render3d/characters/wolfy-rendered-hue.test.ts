// characters-feel-world task 15.10 (Requirement 37.19): Wolfy's readability gain must not turn him pumpkin.
// Renders every active-form body triangle of Wolfy through the toon model (lambert x band + albedo x lift x gain, ACES)
// at the shipped tier values and compares the area-weighted mean hue with the pumpkin reward orange (#ff9a3c, 28.9 deg).
// Measured with the shipped table (hue in degrees, band 208/255, warm triangles only):
//   High   gain 1.5: mean 21.5 (before, gain 1: 17.9), brightest triangle 33.1 (before 27.4)
//   Medium gain 1.5: mean 23.0 (before 19.3),         brightest triangle 35.0 (before 29.5)
//   Low    gain 1.7: mean 24.0 (before 19.3),         brightest triangle 36.4 (before 29.5)
// The brightest lit fur triangles do cross the pumpkin hue (ACES clips red, so brighter orange reads yellower); the body as a whole
// stays red-orange. This test pins the mean with a margin, and records the brightest triangle so a change shows up here.
// **Validates: Requirements 37.19**
import { describe, expect, it } from "vitest";
import { buildForm } from "../../../../game/render3d/characters/build-geometry";
import { gainFor, TIER_BOOST } from "../../../../game/render3d/characters/tier-boost";
import { GRADIENT_BANDS } from "../../../../game/render3d/characters/toon";
import { WOLFY } from "../../../../game/render3d/characters/wolfy";
import { acesFilmic, hexToLinear, lambertRadiance, linearHue } from "../../../../game/render3d/pipeline/shading-model";

const PUMPKIN_HUE = linearHue(hexToLinear("#ff9a3c"));
/** Degrees the mean rendered hue must stay below the pumpkin hue. */
const MARGIN_DEG = 4;
const BAND = GRADIENT_BANDS[2]! / 255;

type Hue = { mean: number; max: number; triangles: number };

function renderedHue(lift: number, gain: number): Hue {
  const g = buildForm(WOLFY.active, WOLFY.heightM.active).body!;
  const col = g.getAttribute("color"), pos = g.getAttribute("position"), idx = g.getIndex()!;
  let sum = 0, area = 0, max = 0, n = 0;
  for (let i = 0; i < idx.count; i += 3) {
    const t = [idx.getX(i), idx.getX(i + 1), idx.getX(i + 2)] as const;
    const p = t.map((v) => [pos.getX(v), pos.getY(v), pos.getZ(v)] as const);
    const a = [p[1]![0] - p[0]![0], p[1]![1] - p[0]![1], p[1]![2] - p[0]![2]] as const;
    const b = [p[2]![0] - p[0]![0], p[2]![1] - p[0]![1], p[2]![2] - p[0]![2]] as const;
    const tri = 0.5 * Math.hypot(a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]);
    const c = [0, 0, 0];
    for (const v of t) { c[0]! += col.getX(v) / 3; c[1]! += col.getY(v) / 3; c[2]! += col.getZ(v) / 3; }
    if (!(c[0]! > 1.5 * c[2]! && Math.max(...c) > 0.02)) continue; // fur only: not the eyes, claws or dark parts
    const alb = c.map((x) => x * gain) as [number, number, number];
    const l = lambertRadiance(alb);
    const hue = linearHue(acesFilmic([0, 1, 2].map((k) => l[k]! * BAND + alb[k]! * lift) as [number, number, number]));
    sum += hue * tri; area += tri; max = Math.max(max, hue); n++;
  }
  return { mean: sum / area, max, triangles: n };
}

describe("Wolfy's rendered fur hue at the shipped gains (task 15.10)", () => {
  it("the pumpkin hue is 28.9 degrees", () => {
    expect(PUMPKIN_HUE).toBeCloseTo(28.9, 1);
  });

  it.each(["high", "medium", "low"] as const)("tier %s: the area-weighted mean hue is at least the margin below the pumpkin", (tier) => {
    const b = TIER_BOOST[tier];
    const h = renderedHue(b.lift, gainFor(b, 0));
    expect(h.triangles).toBeGreaterThan(500);
    expect(h.mean, `mean ${h.mean.toFixed(1)}`).toBeLessThanOrEqual(PUMPKIN_HUE - MARGIN_DEG);
  });

  it("the gain moves the mean hue by under 6 degrees and the brightest triangle stays under 38 degrees", () => {
    for (const tier of ["high", "medium", "low"] as const) {
      const b = TIER_BOOST[tier];
      const before = renderedHue(b.lift, 1);
      const after = renderedHue(b.lift, gainFor(b, 0));
      expect(after.mean - before.mean, tier).toBeLessThan(6);
      expect(after.max, tier).toBeLessThan(38);
    }
  });
});
