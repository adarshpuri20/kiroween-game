// Feature: visual-pipeline-characters, task 2.4: lighting set-up, shading model, visibility rules.
// **Validates: Requirements 6.1, 6.3, 6.6, 8.6, 9.10, 17.2, 17.3, 17.9**
import * as fc from "fast-check";
import { DirectionalLight, HemisphereLight } from "three";
import { describe, expect, it } from "vitest";
import { BAKE, POOL_TINT_LINEAR } from "../../../game/render3d/baked/bake-lighting";
import { BAND_B, inRange, type ValueRange } from "../../../game/render3d/city/environment-band";
import { createLights, HEMI_INTENSITY, KEY_DIR, MOON_INTENSITY, MOON_POSITION } from "../../../game/render3d/lighting";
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
  KEY_COS_SOUTH,
  lambertRadiance,
  MOON_COS_UP,
  NORMAL_SOUTH,
  renderedValue,
  wallOutput,
} from "../../../game/render3d/pipeline/shading-model";
import { ACTOR_SAT_MIN, hslSaturation, relativeLuminance } from "../../../game/render3d/visibility";

/** Lowest rendered luminance any environment surface may reach, even at minimum AO (visibility floor). */
const VISIBILITY_FLOOR = 0.01;

// AO multipliers from the design's BAKE constants (AO_MIN 0.55, WALL_AO_MIN 0.6); roofs get no AO.
// Each class has its Band B range at AO 1 (the base colour). With AO at its minimum the class renders darker,
// but never below the 0.01 visibility floor; at the lamp pool peak it stays under the 0.06 pool cap.
const ENV: readonly { name: string; hex: string; aoMin: number; band: ValueRange; wall?: boolean }[] = [
  { name: "ground", hex: NIGHT_GROUND_COLOUR, aoMin: 0.55, band: BAND_B.slabTop },
  { name: "sidewalk", hex: SIDEWALK_3D, aoMin: 0.55, band: BAND_B.kerbWalk },
  { name: "asphalt", hex: ASPHALT_3D, aoMin: 0.55, band: BAND_B.asphalt },
  { name: "wall", hex: WALL_3D, aoMin: 0.6, band: BAND_B.wall, wall: true },
  { name: "roof", hex: ROOF_3D, aoMin: 1, band: BAND_B.roof },
  { name: "lamp post", hex: LAMP_POST_3D, aoMin: 0.55, band: BAND_B.slabTop },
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

  it("the moon key light casts (ignored by the renderer while shadows are disabled); the fill does not", () => {
    expect(moonlight.castShadow).toBe(true);
    expect(hemisphere.castShadow).toBe(false);
    expect(hemisphere.position.toArray()).toEqual([0, 1, 0]);
  });

  it("uses the Band B colours (blue-grey fill, warm ground bounce) and tuned intensities", () => {
    expect(moonlight.color.getHexString()).toBe("b4c2ea");
    expect(hemisphere.color.getHexString()).toBe("6e7d96");
    expect(hemisphere.groundColor.getHexString()).toBe("7a7468");
    expect(moonlight.intensity).toBe(MOON_INTENSITY);
    expect(hemisphere.intensity).toBe(HEMI_INTENSITY);
  });

  it("shines along KEY_DIR: cos 0.72 on an up-facing surface, 0.60 on a south-facing wall", () => {
    const p = moonlight.position;
    const len = p.length();
    expect(p.x / len).toBeCloseTo(KEY_DIR[0], 6);
    expect(p.y / len).toBeCloseTo(KEY_DIR[1], 6);
    expect(p.z / len).toBeCloseTo(KEY_DIR[2], 6);
    expect(MOON_COS_UP).toBeCloseTo(0.72, 2);
    expect(KEY_COS_SOUTH).toBeCloseTo(0.6, 2);
    // The visible moon mesh stays where it was.
    expect(MOON_POSITION).toEqual({ x: -190, y: 190, z: -285 });
  });
});

describe("shading model", () => {
  it("renders the asphalt inside Band B's asphalt range, under the rendered-asphalt cap", () => {
    const lum = renderedValue(hexToLinear(ASPHALT_3D), 1);
    expect(inRange(lum, BAND_B.asphalt)).toBe(true);
    expect(ASPHALT_RENDERED_MAX_LUM).toBe(BAND_B.asphalt.max);
  });

  it("a south-facing surface gets the south key cosine and the half hemisphere mix", () => {
    const up = lambertRadiance([1, 1, 1]);
    const south = lambertRadiance([1, 1, 1], NORMAL_SOUTH);
    expect(south[1]).toBeLessThan(up[1]);
    expect(south[1]).toBeGreaterThan(0);
  });

  it("acesFilmic anchors: black, mid grey, white", () => {
    expect(acesFilmic([0, 0, 0])).toEqual([0, 0, 0]);
    const mid = acesFilmic([0.18, 0.18, 0.18]);
    expect(mid[0]).toBeGreaterThan(0.2);
    expect(mid[0]).toBeLessThan(0.23);
    expect(acesFilmic([100, 100, 100])).toEqual([1, 1, 1]);
  });

  it.each(ENV)("renders $name inside Band B (base), above the floor at AO minimum, under the cap at the pool peak", ({ hex, aoMin, band, wall }) => {
    const a = hexToLinear(hex);
    const lum = (ao: number, add?: readonly [number, number, number]): number =>
      wall ? relativeLuminance(wallOutput([a[0] * ao, a[1] * ao, a[2] * ao])) : renderedValue(a, ao, add);
    expect(inRange(lum(1), band), `${hex} renders at ${lum(1)}`).toBe(true);
    expect(lum(aoMin)).toBeGreaterThanOrEqual(VISIBILITY_FLOOR);
    if (!wall) {
      expect(renderedValue(a, 1, POOL_PEAK_ADD)).toBeLessThanOrEqual(Math.max(band.max, BAKE.BAKE_POOL_PEAK_LUM));
      expect(renderedValue(a, 1, POOL_PEAK_ADD)).toBeGreaterThanOrEqual(band.min);
    }
  });

  it.each(ENV)("keeps $name base colour at HSL saturation <= Band B's 0.40", ({ hex }) => {
    expect(hslSaturation(hex)).toBeLessThanOrEqual(BAND_B.satMax);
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

  it("exposes Band B, the Actor saturation floor and no Spec A environment constants", async () => {
    expect([BAND_B.satMax, ACTOR_SAT_MIN]).toEqual([0.4, 0.45]);
    const mod: Record<string, unknown> = await import("../../../game/render3d/visibility");
    for (const name of ["ENV_VALUE_MIN", "ENV_VALUE_MAX", "ENV_SAT_MAX"]) expect(mod[name]).toBeUndefined();
    expect(relativeLuminance([1, 1, 1])).toBeCloseTo(1, 10);
  });
});
