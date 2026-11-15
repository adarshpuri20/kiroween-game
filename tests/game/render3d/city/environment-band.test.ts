import { describe, expect, it } from "vitest";
import { BAND_B, inRange } from "../../../../game/render3d/city/environment-band";
import { BUILDING_COLOURS, GASLAMP_PALETTE } from "../../../../game/render3d/city/palette";
import { BAND_B as reExported, hslSaturation } from "../../../../game/render3d/visibility";

function hue(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  const r = ((n >> 16) & 255) / 255;
  const g = ((n >> 8) & 255) / 255;
  const b = (n & 255) / 255;
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  if (d === 0) return 0;
  let h: number;
  if (max === r) h = ((g - b) / d) % 6;
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return (h * 60 + 360) % 360;
}

describe("Environment_Value_Band_B", () => {
  it("has the corrected wall band 0.08 to 0.16", () => {
    expect(BAND_B.wall).toEqual({ min: 0.08, max: 0.16 });
    expect(BAND_B.asphalt).toEqual({ min: 0.02, max: 0.04 });
    expect(BAND_B.kerbWalk).toEqual({ min: 0.04, max: 0.08 });
    expect(BAND_B.roof).toEqual({ min: 0.08, max: 0.18 });
  });

  it("wall.min is at least 2 x asphalt.max", () => {
    expect(BAND_B.wall.min).toBeGreaterThanOrEqual(2 * BAND_B.asphalt.max);
  });

  it("is re-exported by visibility.ts", () => {
    expect(reExported).toBe(BAND_B);
  });

  it("inRange is inclusive", () => {
    expect(inRange(0.08, BAND_B.wall)).toBe(true);
    expect(inRange(0.16, BAND_B.wall)).toBe(true);
    expect(inRange(0.07, BAND_B.wall)).toBe(false);
  });

  it("palette colours keep saturation and hue limits", () => {
    for (const hex of Object.values(GASLAMP_PALETTE)) {
      expect(hslSaturation(hex)).toBeLessThanOrEqual(BAND_B.satMax);
      const h = hue(hex);
      expect(h < BAND_B.hueBanned.from || h > BAND_B.hueBanned.to).toBe(true);
    }
    expect(BUILDING_COLOURS).toHaveLength(3);
  });
});
