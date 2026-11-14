// Feature: visual-pipeline-characters, task 2.4: lighting set-up, shading model, visibility rules.
// **Validates: Requirements 6.1, 6.3, 6.6, 8.6, 9.10, 17.2, 17.3, 17.9**
import * as fc from "fast-check";
import { DirectionalLight, HemisphereLight } from "three";
import { describe, expect, it } from "vitest";
import { BAKE, POOL_TINT_LINEAR } from "../../../game/render3d/baked/bake-lighting";
import { createLights, MOON_INTENSITY, HEMI_INTENSITY } from "../../../game/render3d/lighting";
import {
  ASPHALT_3D,
  LAMP_POST_3D,
  NIGHT_GROUND_COLOUR,
  ROOF_3D,
  SIDEWALK_3D,
  WALL_3D,
} from "../../../game/render3d/materials";
import {
  acesFilmic,
  ASPHALT_RENDERED_MAX_LUM,
  hexToLinear,
  MOON_COS_UP,
  renderedValue,
} from "../../../game/render3d/pipeline/shading-model";
import {
  ACTOR_SAT_MIN,
  ENV_SAT_MAX,
  ENV_VALUE_MAX,
  ENV_VALUE_MIN,
  hslSaturation,
  relativeLuminance,
} from "../../../game/render3d/visibility";

// AO multipliers from the design's BAKE constants (AO_MIN 0.55, WALL_AO_MIN 0.6); roofs get no AO.
const ENV: readonly { name: string; hex: string; aoMin: number }[] = [
  { name: "ground", hex: NIGHT_GROUND_COLOUR, aoMin: 0.55 },
  { name: "sidewalk", hex: SIDEWALK_3D, aoMin: 0.55 },
  { name: "asphalt", hex: ASPHALT_3D, aoMin: 0.55 },
  { name: "wall", hex: WALL_3D, aoMin: 0.6 },
  { name: "roof", hex: ROOF_3D, aoMin: 1 },
  { name: "lamp post", hex: LAMP_POST_3D, aoMin: 0.55 },
];
// Warm pool add at a lamp base: the tuned POOL_GAIN (task 2.5) times the pool tint, in linear RGB.
const POOL_PEAK_ADD = POOL_TINT_LINEAR.map((c) => c * BAKE.POOL_GAIN) as unknown as readonly [number, number, number];

describe("lighting set-up", () => {
  const { moonlight, hemisphere } = createLights();

  it("has exactly one directional and one hemisphere light", () => {
    expect(moonlight).toBeInstanceOf(DirectionalLight);
    expect(hemisphere).toBeInstanceOf(HemisphereLight);
    expect(moonlight.name).toBe("moonlight");
    expect(hemisphere.name).toBe("hemisphere");
  });

  it("casts no shadows", () => {
    expect(moonlight.castShadow).toBe(false);
    expect(hemisphere.position.toArray()).toEqual([0, 1, 0]);
  });

  it("uses the moon colours and tuned intensities", () => {
    expect(moonlight.color.getHexString()).toBe("9fb4ff");
    expect(hemisphere.color.getHexString()).toBe("4a3a82");
    expect(hemisphere.groundColor.getHexString()).toBe("1c1236");
    expect(moonlight.intensity).toBe(MOON_INTENSITY);
    expect(hemisphere.intensity).toBe(HEMI_INTENSITY);
  });

  it("shines along (-190, 190, -285) with cos = 190/391 on an up-facing surface", () => {
    expect(moonlight.position.toArray()).toEqual([-190, 190, -285]);
    expect(MOON_COS_UP).toBeCloseTo(190 / 391, 2);
  });
});

describe("shading model", () => {
  it("renders the asphalt in [0.01, 0.035]", () => {
    const lum = renderedValue(hexToLinear(ASPHALT_3D), 1);
    expect(lum).toBeGreaterThanOrEqual(0.01);
    expect(lum).toBeLessThanOrEqual(ASPHALT_RENDERED_MAX_LUM);
  });

  it("acesFilmic anchors: black, mid grey, white", () => {
    expect(acesFilmic([0, 0, 0])).toEqual([0, 0, 0]);
    const mid = acesFilmic([0.18, 0.18, 0.18]);
    expect(mid[0]).toBeGreaterThan(0.2);
    expect(mid[0]).toBeLessThan(0.23);
    expect(acesFilmic([100, 100, 100])).toEqual([1, 1, 1]);
  });

  it.each(ENV)("renders $name inside the Environment_Value_Band at AO minimum and pool peak", ({ hex, aoMin }) => {
    const a = hexToLinear(hex);
    expect(renderedValue(a, aoMin)).toBeGreaterThanOrEqual(ENV_VALUE_MIN);
    expect(renderedValue(a, aoMin)).toBeLessThanOrEqual(ENV_VALUE_MAX);
    expect(renderedValue(a, 1, POOL_PEAK_ADD)).toBeLessThanOrEqual(ENV_VALUE_MAX);
    expect(renderedValue(a, 1, POOL_PEAK_ADD)).toBeGreaterThanOrEqual(ENV_VALUE_MIN);
  });

  it.each(ENV)("keeps $name base colour at HSL saturation <= 0.45", ({ hex }) => {
    expect(hslSaturation(hex)).toBeLessThanOrEqual(ENV_SAT_MAX);
  });

  it("Property 13: tone mapping is monotone and bounded", () => {
    // Feature: visual-pipeline-characters, Property 13: Tone mapping is monotone and bounded
    // **Validates: Requirements 8.6, 9.10**
    fc.assert(
      fc.property(fc.double({ min: 0, max: 50, noNaN: true }), fc.double({ min: 0, max: 50, noNaN: true }), (x, y) => {
        const [lo, hi] = x <= y ? [x, y] : [y, x];
        const a = acesFilmic([lo, lo, lo]);
        const b = acesFilmic([hi, hi, hi]);
        for (let i = 0; i < 3; i++) {
          expect(b[i]!).toBeGreaterThanOrEqual(a[i]! - 1e-9);
          expect(a[i]!).toBeGreaterThanOrEqual(0);
          expect(b[i]!).toBeLessThanOrEqual(1);
        }
      }),
      { numRuns: 200 },
    );
    fc.assert(
      fc.property(fc.tuple(fc.double({ min: 0, max: 1e4, noNaN: true }), fc.double({ min: 0, max: 1e4, noNaN: true }), fc.double({ min: 0, max: 1e4, noNaN: true })), (c) => {
        const o = acesFilmic(c);
        return o.every((v) => v >= 0 && v <= 1) && relativeLuminance(o) <= 1;
      }),
      { numRuns: 200 },
    );
  });
});

describe("visibility rules", () => {
  it("hslSaturation of known colours", () => {
    expect(hslSaturation("#bd7f40")).toBeCloseTo(0.49, 2);
    expect(hslSaturation("#9a8570")).toBeCloseTo(0.17, 2);
    expect(hslSaturation("#808080")).toBe(0);
  });

  it("exposes the band and saturation constants", () => {
    expect([ENV_VALUE_MIN, ENV_VALUE_MAX, ENV_SAT_MAX, ACTOR_SAT_MIN]).toEqual([0.01, 0.12, 0.45, 0.45]);
    expect(relativeLuminance([1, 1, 1])).toBeCloseTo(1, 10);
  });
});
