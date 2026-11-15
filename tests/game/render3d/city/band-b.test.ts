// Feature: visual-city-shape, task 13.1: the environment colours under the new key light land in Band B.
// CPU scene model: shading-model.ts (key light KEY_DIR plus hemisphere fill, ACES tone mapping).
// **Validates: Requirements 5.5, 10.2, 10.3, 10.4, 10.5, 10.6, 10.7**
import * as fc from "fast-check";
import { DirectionalLight, HemisphereLight } from "three";
import { describe, expect, it } from "vitest";
import { BAND_B, inRange, type ValueRange } from "../../../../game/render3d/city/environment-band";
import {
  BRICK,
  GASLAMP_PALETTE,
  GREEN,
  KERB_STONE,
  PLAZA,
  SIDEWALK_STONE,
  SLAB_SOIL,
  SLAB_STONE,
  SLAB_TOP,
  STUCCO,
  WOOD_TRIM,
  ASPHALT,
} from "../../../../game/render3d/city/palette";
import { CAP_FACTOR, CAP_FACTOR_F1, EDGE_FACTOR } from "../../../../game/render3d/city/roof";
import { createLights, HEMI_SKY_COLOUR, KEY_DIR } from "../../../../game/render3d/lighting";
import {
  acesFilmic,
  hexToLinear,
  lambertRadiance,
  linearHue,
  renderedLuminance,
  wallOutput,
} from "../../../../game/render3d/pipeline/shading-model";
import { hslSaturation, relativeLuminance, type Vec3 } from "../../../../game/render3d/visibility";

const JITTER = 0.06; // facade.ts: wall colour jitter of at most +-6%

function scaled(hex: string, f: number): Vec3 {
  const l = hexToLinear(hex);
  return [Math.min(1, l[0] * f), Math.min(1, l[1] * f), Math.min(1, l[2] * f)];
}
const upLum = (hex: string, f = 1): number => renderedLuminance(lambertRadiance(scaled(hex, f)));
const wallLum = (hex: string, f = 1): number => relativeLuminance(wallOutput(scaled(hex, f)));
const upHue = (hex: string, f = 1): number => linearHue(acesFilmic(lambertRadiance(scaled(hex, f))));
const wallHue = (hex: string, f = 1): number => linearHue(wallOutput(scaled(hex, f)));
const notViolet = (h: number): boolean => h < BAND_B.hueBanned.from || h > BAND_B.hueBanned.to;
const hueOf = (hex: string): number => linearHue(hexToLinear(hex));

const GROUND: readonly [string, string, ValueRange][] = [
  ["ASPHALT", ASPHALT, BAND_B.asphalt],
  ["KERB_STONE", KERB_STONE, BAND_B.kerbWalk],
  ["SIDEWALK_STONE", SIDEWALK_STONE, BAND_B.kerbWalk],
  ["SLAB_TOP", SLAB_TOP, BAND_B.slabTop],
  // The deck's bevel, side and park or plaza patches sit in the slabTop band too (task 9.2 note).
  ["SLAB_STONE", SLAB_STONE, BAND_B.slabTop],
  ["SLAB_SOIL", SLAB_SOIL, BAND_B.slabTop],
  ["GREEN", GREEN, BAND_B.slabTop],
  ["PLAZA", PLAZA, BAND_B.slabTop],
];
const WALLS: readonly [string, string][] = [
  ["BRICK", BRICK],
  ["STUCCO", STUCCO],
  ["WOOD_TRIM", WOOD_TRIM],
];

describe("Band B: ground-like classes (up-facing, key light)", () => {
  it.each(GROUND)("%s renders inside its band, without a violet cast", (_n, hex, band) => {
    const v = upLum(hex);
    expect(inRange(v, band), `${hex} renders at ${v}`).toBe(true);
    expect(notViolet(upHue(hex))).toBe(true);
  });
});

describe("Band B: walls (south-facing, key light and wall shade)", () => {
  it.each(WALLS)("%s stays inside the wall band at the jitter extremes", (_n, hex) => {
    for (const j of [1 - JITTER, 1, 1 + JITTER]) {
      const v = wallLum(hex, j);
      expect(inRange(v, BAND_B.wall), `${hex} x${j} renders at ${v}`).toBe(true);
      expect(notViolet(wallHue(hex, j))).toBe(true);
    }
  });

  it("every wall is at least 2.5 x the asphalt (CPU target), and the band edges agree", () => {
    const asphalt = upLum(ASPHALT);
    for (const [, hex] of WALLS) expect(wallLum(hex, 1 - JITTER) / asphalt).toBeGreaterThanOrEqual(BAND_B.wallOverGroundCpuMin);
    expect(BAND_B.wall.min).toBeGreaterThanOrEqual(2 * BAND_B.asphalt.max);
  });

  it("Property 18: any jitter in +-6% keeps the wall luminance inside the band", () => {
    fc.assert(
      fc.property(fc.constantFrom(...WALLS), fc.double({ min: 1 - JITTER, max: 1 + JITTER, noNaN: true }), ([, hex], j) => {
        expect(inRange(wallLum(hex, j), BAND_B.wall)).toBe(true);
      }),
      { numRuns: 200 },
    );
  });
});

describe("Band B: roofs (up-facing cap and lighter edge)", () => {
  it.each(WALLS)("%s roof cap and edge stay inside the roof band and are lighter than the wall", (_n, hex) => {
    for (const j of [1 - JITTER, 1 + JITTER]) {
      for (const f of [CAP_FACTOR, CAP_FACTOR_F1, EDGE_FACTOR]) {
        const v = upLum(hex, f * j);
        expect(inRange(v, BAND_B.roof), `${hex} x${f * j} renders at ${v}`).toBe(true);
        expect(notViolet(upHue(hex, f * j))).toBe(true);
      }
      expect(upLum(hex, EDGE_FACTOR * j)).toBeGreaterThan(upLum(hex, CAP_FACTOR * j));
      expect(upLum(hex, CAP_FACTOR * j)).toBeGreaterThan(wallLum(hex, j));
    }
  });
});

describe("Band B: kerb over ground, saturation, hue, lights", () => {
  it("the kerb is at least 1.5 x the asphalt (CPU target)", () => {
    expect(upLum(KERB_STONE) / upLum(ASPHALT)).toBeGreaterThanOrEqual(BAND_B.kerbOverGroundCpuMin);
  });

  it("every palette colour has saturation <= 0.40 and an albedo hue outside 240 to 300", () => {
    for (const hex of Object.values(GASLAMP_PALETTE)) {
      expect(hslSaturation(hex)).toBeLessThanOrEqual(BAND_B.satMax);
      expect(notViolet(hueOf(hex))).toBe(true);
    }
  });

  it("the scene has at most two lights, and the hemisphere fill is blue-grey, not violet", () => {
    const { moonlight, hemisphere } = createLights();
    expect([moonlight, hemisphere].filter((l) => l instanceof DirectionalLight || l instanceof HemisphereLight)).toHaveLength(2);
    const h = linearHue(hexToLinear(HEMI_SKY_COLOUR));
    expect(h).toBeGreaterThan(200);
    expect(h).toBeLessThan(BAND_B.hueBanned.from);
  });

  it("the key light shines from above, behind the camera (south) and slightly west", () => {
    expect(Math.hypot(...KEY_DIR)).toBeCloseTo(1, 6);
    expect(KEY_DIR[0]).toBeLessThan(0);
    expect(KEY_DIR[1]).toBeCloseTo(0.72, 2);
    expect(KEY_DIR[2]).toBeCloseTo(0.6, 2);
    const { moonlight } = createLights();
    const p = moonlight.position;
    const len = p.length();
    expect([p.x / len, p.y / len, p.z / len]).toEqual([KEY_DIR[0], KEY_DIR[1], KEY_DIR[2]].map((c) => expect.closeTo(c, 6)));
  });
});
