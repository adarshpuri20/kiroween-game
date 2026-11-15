// Property 25: Facade detail is deterministic and keeps the mean.
// **Validates: Requirements 7.1, 7.2, 7.3, 7.5, 7.6**
import { describe, expect, it } from "vitest";
import fc from "fast-check";
import {
  BRICK_H, BRICK_W, FACADE_KINDS, FADE_END_PX, FADE_START_PX, PATTERN_MAX, PATTERN_MIN, STONE_H, STONE_W, TINT_B, TINT_RG,
  detailFade, facadeKindFor, patternMultiplier, patternTile, windowTint,
} from "../../../../game/render3d/city/facade-detail";
import {
  ROOF_TEXTURE_MEAN, ROOF_TEXTURE_SIZE, meanLuminance, roofTextureBytes,
} from "../../../../game/render3d/city/roof-texture";

const seed = fc.integer({ min: 0, max: 0x7fffffff });

describe("facade detail (Property 25)", () => {
  it("material choice is deterministic and near 40/35/25", () => {
    fc.assert(
      fc.property(seed, (s) => {
        const counts = { brick: 0, stucco: 0, stone: 0 };
        for (let i = 0; i < 4000; i++) {
          const k = facadeKindFor(s, i);
          expect(facadeKindFor(s, i)).toBe(k);
          counts[k]++;
        }
        expect(Math.abs(counts.brick / 4000 - 0.4)).toBeLessThan(0.04);
        expect(Math.abs(counts.stucco / 4000 - 0.35)).toBeLessThan(0.04);
        expect(Math.abs(counts.stone / 4000 - 0.25)).toBeLessThan(0.04);
      }),
      { numRuns: 20 },
    );
  });

  it("window tints stay in bounds, warm and repeatable", () => {
    fc.assert(
      fc.property(seed, fc.nat(100000), (s, w) => {
        const [r, g, b] = windowTint(s, w);
        expect(windowTint(s, w)).toEqual([r, g, b]);
        expect(r).toBeGreaterThanOrEqual(1 - TINT_RG);
        expect(r).toBeLessThanOrEqual(1 + TINT_RG);
        expect(g).toBeGreaterThanOrEqual(1 - TINT_RG);
        expect(b).toBeGreaterThanOrEqual(1 - TINT_B);
        expect(b).toBeLessThanOrEqual(1 + TINT_B);
        expect(r).toBeGreaterThanOrEqual(g);
        expect(g).toBeGreaterThanOrEqual(b);
      }),
    );
  });

  for (const kind of FACADE_KINDS) {
    it(`${kind} multiplier stays in range and has mean 1 within 1%`, () => {
      const t = patternTile(kind);
      const n = 128;
      let sum = 0;
      for (let j = 0; j < n; j++) {
        for (let i = 0; i < n; i++) {
          const m = patternMultiplier(kind, ((i + 0.31) / n) * t.u, ((j + 0.67) / n) * t.v);
          expect(m).toBeGreaterThanOrEqual(PATTERN_MIN);
          expect(m).toBeLessThanOrEqual(PATTERN_MAX);
          sum += m;
        }
      }
      expect(Math.abs(sum / (n * n) - 1)).toBeLessThan(0.01);
    });
  }

  it("brick and stone blocks are 1.5 to 3 m and the block tone varies by about 10% (readable at play zoom)", () => {
    for (const [kind, w] of [["brick", BRICK_W], ["stone", STONE_W]] as const) {
      expect(w).toBeGreaterThanOrEqual(1.5);
      expect(w).toBeLessThanOrEqual(3);
      const t = patternTile(kind);
      const n = 96;
      let lo = Infinity;
      let hi = -Infinity;
      for (let j = 0; j < n; j++) {
        for (let i = 0; i < n; i++) {
          const m = patternMultiplier(kind, ((i + 0.5) / n) * t.u, ((j + 0.5) / n) * t.v);
          lo = Math.min(lo, m);
          hi = Math.max(hi, m);
        }
      }
      expect(hi - lo).toBeGreaterThanOrEqual(0.15); // block faces versus mortar span at least +/-7.5%
      expect(hi - lo).toBeLessThanOrEqual(PATTERN_MAX - PATTERN_MIN);
    }
    // stucco stays subtle
    const st = patternTile("stucco");
    let sMin = Infinity;
    let sMax = -Infinity;
    for (let j = 0; j < 64; j++) {
      for (let i = 0; i < 64; i++) {
        const m = patternMultiplier("stucco", (i / 64) * st.u, (j / 64) * st.v);
        sMin = Math.min(sMin, m);
        sMax = Math.max(sMax, m);
      }
    }
    expect(sMax - sMin).toBeLessThan(0.12);
  });

  it("the distance fade keeps full detail at play zoom (0.3 to 0.5 m/px) and goes flat below 1 px per course", () => {
    for (const kind of FACADE_KINDS) {
      const course = kind === "brick" ? BRICK_H : kind === "stone" ? STONE_H : 1;
      for (const mpp of [0.3, 0.4, 0.5]) expect(detailFade(course, mpp)).toBe(1);
      expect(detailFade(course, course / FADE_END_PX)).toBe(0);
      expect(detailFade(course, course / FADE_START_PX)).toBe(1);
      expect(detailFade(course, course * 0.75)).toBeGreaterThan(0);
      expect(detailFade(course, course * 0.75)).toBeLessThan(1);
    }
  });

  it("roof texture bytes repeat, and the mean is 0.92 with darker joints", () => {
    fc.assert(
      fc.property(seed, (s) => {
        const a = roofTextureBytes(s);
        expect(a.length).toBe(ROOF_TEXTURE_SIZE * ROOF_TEXTURE_SIZE * 4);
        expect(roofTextureBytes(s)).toEqual(a);
        expect(Math.abs(meanLuminance(a) - ROOF_TEXTURE_MEAN)).toBeLessThan(0.005);
        // Row 15 is a joint row; row 8 is face. Joints are darker on average.
        let joint = 0;
        let face = 0;
        for (let x = 0; x < ROOF_TEXTURE_SIZE; x++) {
          joint += a[(15 * ROOF_TEXTURE_SIZE + x) * 4] ?? 0;
          face += a[(8 * ROOF_TEXTURE_SIZE + x) * 4] ?? 0;
        }
        expect(joint).toBeLessThan(face);
      }),
      { numRuns: 25 },
    );
  });
});
