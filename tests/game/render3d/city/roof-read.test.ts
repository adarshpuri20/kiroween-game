// Roof-read fix (from the gate-3 playtest): pitched roofs on most buildings, baked slope shading.
// **Validates: Requirements 4.1, 4.2, 4.10**
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { addPyramid, TAN_MIN_PITCH } from "../../../../game/render3d/city/roof-gothic";
import { createCountingMesh, SLOPE_SHADE_DARK, SLOPE_SHADE_LIT, slopeShade } from "../../../../game/render3d/city/roof-mesh";
import { drawBase } from "../../../../game/render3d/city/roof-towers";
import type { Ring } from "../../../../game/render3d/city/ring";
import { propConfig } from "../../../support/prop-config";

const rect = (w: number, h: number): Ring => [[0, 0], [w, 0], [w, h], [0, h]];
const lShape: Ring = [[0, 0], [30, 0], [30, 10], [10, 10], [10, 30], [0, 30]];

describe("slopeShade", () => {
  it("leaves flat and vertical faces alone", () => {
    expect(slopeShade(0, 1, 0)).toBe(1);
    expect(slopeShade(1, 0, 0)).toBe(1);
    expect(slopeShade(0, -1, 0)).toBe(1);
  });

  it("is brightest facing the key light (south-west) and darkest facing away, always inside the range", () => {
    const toward = slopeShade(-0.5, 0.5, 0.86);
    const away = slopeShade(0.5, 0.5, -0.86);
    expect(toward).toBeGreaterThan(away);
    expect(toward).toBeLessThanOrEqual(SLOPE_SHADE_LIT + 1e-9);
    expect(away).toBeGreaterThanOrEqual(SLOPE_SHADE_DARK - 1e-9);
    fc.assert(
      fc.property(fc.double({ min: 0.1, max: 1, noNaN: true }), fc.double({ min: 0.16, max: 0.69, noNaN: true }), fc.double({ min: -1, max: 1, noNaN: true }), (x, y, z) => {
        const s = slopeShade(x, y, z);
        expect(s).toBeGreaterThanOrEqual(SLOPE_SHADE_DARK - 1e-9);
        expect(s).toBeLessThanOrEqual(SLOPE_SHADE_LIT + 1e-9);
      }),
      propConfig("slope shade range"),
    );
  });
});

describe("drawBase fallback chain", () => {
  it("a gable too wide for its rise becomes a hip, not a parapet", () => {
    const r = drawBase(createCountingMesh(), rect(60, 40), 20, "gable", Infinity);
    expect(r.style).toBe("hip");
    expect(r.rise).toBeGreaterThan(5);
  });

  it("a notched L footprint still gets a pitched roof", () => {
    expect(drawBase(createCountingMesh(), lShape, 20, "hip", Infinity).style).not.toBe("parapet");
  });

  it("a tiny footprint falls back to a parapet", () => {
    expect(drawBase(createCountingMesh(), rect(1.5, 1.5), 20, "hip", Infinity).style).toBe("parapet");
  });

  it("the pyramid keeps the minimum pitch on the nearest edge and stays under the rise cap", () => {
    const rise = addPyramid(createCountingMesh(), rect(8, 8), 20);
    expect(rise).toBeCloseTo(TAN_MIN_PITCH * 4, 1);
    expect(addPyramid(createCountingMesh(), rect(80, 80), 20)).toBeLessThanOrEqual(13);
  });
});
