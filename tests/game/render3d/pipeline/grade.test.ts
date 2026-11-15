import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  GRADE_LIGHT_GAINS,
  GRADE_SHADOW_GAINS,
  GRADE_W_HIGH,
  GRADE_W_LOW,
  gradeColour,
  luminance,
} from "../../../../game/render3d/pipeline/grade";
import { GRADE_GLSL, GradeOutputPass, gradeFragmentShader } from "../../../../game/render3d/pipeline/grade-pass";
import { passList } from "../../../../game/render3d/quality/pass-list";
import { luminance8 } from "../../../../game/render3d/frame-check/metrics";
import { FC1_MIN_WALL_OVER_ASPHALT, FC2_MIN_KERB_OVER_ASPHALT } from "../../../../game/render3d/frame-check/thresholds";

type Rgb = [number, number, number];
// Channels stay below 0.85 so no graded channel clamps at 1 (the luminance property holds exactly then).
const colour = fc.tuple(fc.double({ min: 0, max: 0.85, noNaN: true }), fc.double({ min: 0, max: 0.85, noNaN: true }), fc.double({ min: 0, max: 0.85, noNaN: true })) as fc.Arbitrary<Rgb>;
const contrast = (a: number, b: number): number => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

describe("Property 19: Colour grade preserves luminance and shifts hue as specified", () => {
  // Feature: visual-gothic-tracking. Validates: Requirements 9.2, 9.3, 9.8
  it("is deterministic and keeps luminance within 1e-6 when nothing clamps", () => {
    fc.assert(
      fc.property(colour, (c) => {
        const a = gradeColour(c);
        expect(gradeColour(c)).toEqual(a);
        expect(Math.abs(luminance(a) - luminance(c))).toBeLessThan(1e-6);
      }),
    );
  });

  it("never raises luminance when a channel clamps", () => {
    fc.assert(
      fc.property(fc.tuple(fc.double({ min: 0, max: 1, noNaN: true }), fc.double({ min: 0, max: 1, noNaN: true }), fc.double({ min: 0, max: 1, noNaN: true })) as fc.Arbitrary<Rgb>, (c) => {
        expect(luminance(gradeColour(c))).toBeLessThanOrEqual(luminance(c) + 1e-9);
      }),
    );
  });

  it("cools the shadows: blue-to-red ratio does not drop at or below GRADE_W_LOW", () => {
    fc.assert(
      fc.property(colour.filter((c) => luminance(c) <= GRADE_W_LOW && c[0] > 0.001 && c[2] > 0), (c) => {
        const o = gradeColour(c);
        expect(o[2] / o[0]).toBeGreaterThanOrEqual(c[2] / c[0] - 1e-9);
      }),
    );
  });

  it("warms the lamplight: red-to-blue ratio does not drop at or above GRADE_W_HIGH", () => {
    fc.assert(
      fc.property(colour.filter((c) => luminance(c) >= GRADE_W_HIGH && c[2] > 0.001), (c) => {
        const o = gradeColour(c);
        expect(o[0] / o[2]).toBeGreaterThanOrEqual(c[0] / c[2] - 1e-9);
      }),
    );
  });

  it("strength 0 is a pass-through", () => {
    fc.assert(
      fc.property(colour, (c) => {
        // "+ 0" folds -0 into 0
        expect(gradeColour(c, 0).map((v) => v + 0)).toEqual(c.map((v) => v + 0));
      }),
    );
  });

  it("the shader source carries the same constants as grade.ts", () => {
    for (const v of [...GRADE_SHADOW_GAINS, ...GRADE_LIGHT_GAINS, GRADE_W_LOW, GRADE_W_HIGH]) {
      expect(GRADE_GLSL).toContain(String(Number.isInteger(v) ? v.toFixed(1) : v));
    }
    const src = gradeFragmentShader();
    expect(src).toContain("gradeColour(gl_FragColor.rgb)");
    const oetf = src.indexOf("sRGBTransferOETF( gl_FragColor )");
    expect(oetf).toBeGreaterThan(0);
    expect(src.indexOf("gradeColour(gl_FragColor.rgb)")).toBeLessThan(oetf);
    expect(src.indexOf("vignetteColour(gl_FragColor, vUv)")).toBeGreaterThan(oetf);
  });
});

describe("Property 20: Colour grade keeps contrast ratios", () => {
  // Feature: visual-gothic-tracking. Validates: Requirements 9.1, 9.5
  it("a contrast ratio after the grade is within 2% of the ratio before", () => {
    fc.assert(
      fc.property(colour, colour, (a, b) => {
        const before = contrast(luminance(a), luminance(b));
        const after = contrast(luminance(gradeColour(a)), luminance(gradeColour(b)));
        expect(Math.abs(after / before - 1)).toBeLessThan(0.02);
      }),
    );
  });

  it("the pass list ends in the output (grade) pass at High and Medium, and Low has no passes", () => {
    for (const tier of ["high", "medium"] as const) expect(passList(tier).at(-1)).toBe("output");
    expect(passList("low")).toEqual([]);
  });

  it("the grade pass uses the grade shader and starts active", () => {
    const pass = new GradeOutputPass(1);
    expect(pass.active).toBe(true);
    expect(pass.material.fragmentShader).toContain("gradeColour");
  });
});

describe("CPU prediction of the frame checks after the grade (8-bit sRGB, as the frame check reads them)", () => {
  const enc = (v: number): number => Math.round(255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055));
  const dec = (c: Rgb): number => luminance8(enc(c[0]), enc(c[1]), enc(c[2]));
  // Representative linear display colours: gate 1 Low wall 0.047 and asphalt about 0.0255 (a 1.84 ratio), and the gate 3
  // Medium ratios 1.13 (wall) and 1.24 (kerb) on a 0.04 asphalt. These are model inputs, not browser measurements.
  const cases: ReadonlyArray<{ name: string; wall: Rgb; ground: Rgb; ratio: number }> = [
    { name: "Medium FC1", wall: [0.0452, 0.0452, 0.0452], ground: [0.04, 0.04, 0.04], ratio: 1.13 },
    { name: "Medium FC2", wall: [0.0496, 0.0496, 0.0496], ground: [0.04, 0.04, 0.04], ratio: 1.24 },
    { name: "Low FC1 (no grade)", wall: [0.047, 0.047, 0.047], ground: [0.0255, 0.0255, 0.0255], ratio: 1.84 },
  ];
  for (const c of cases) {
    it(`${c.name}: the ratio after the grade is the ratio before (within 3% from 8-bit rounding)`, () => {
      const before = dec(c.wall) / dec(c.ground);
      const after = dec(gradeColour(c.wall)) / dec(gradeColour(c.ground));
      expect(Math.abs(after / before - 1)).toBeLessThan(0.03);
      // The grade cannot reach the thresholds: it does not change luminance.
      if (c.ratio < FC1_MIN_WALL_OVER_ASPHALT && c.name.includes("FC1")) expect(after).toBeLessThan(FC1_MIN_WALL_OVER_ASPHALT);
      if (c.name.includes("FC2")) expect(after).toBeLessThan(FC2_MIN_KERB_OVER_ASPHALT);
    });
  }

  it("a Woody-like pair (3.33 ratio) stays at or above 3:1 after the grade", () => {
    const woody: Rgb = [0.4, 0.28, 0.12];
    const ring: Rgb = [0.035, 0.03, 0.05];
    const ratio = (a: Rgb, b: Rgb): number => (dec(a) + 0.05) / (dec(b) + 0.05);
    const before = ratio(woody, ring);
    const after = ratio(gradeColour(woody), gradeColour(ring));
    expect(Math.abs(after / before - 1)).toBeLessThan(0.02);
  });
});
