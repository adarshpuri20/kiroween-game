// Feature: render-3d, Property 11: Pickup visibility
// **Validates: Requirements 8.1, 8.2, 8.4, 8.5, 8.6, 8.7**
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  applyVisibility,
  powerUpPulseScale,
  visiblePowerUpIndices,
  visibleTreatIndices,
} from "../../../game/render3d/pickups";
import { propConfig } from "../../support/prop-config";

describe("pickups", () => {
  it("Property 11: visible indices are exactly the false entries", () => {
    const flags = fc.array(fc.boolean(), { maxLength: 200 });
    fc.assert(
      fc.property(flags, flags, (eaten, taken) => {
        const expectIds = (a: boolean[]) => a.flatMap((v, i) => (v ? [] : [i]));
        const t = visibleTreatIndices(eaten);
        const p = visiblePowerUpIndices(taken);
        const count = { value: -1 };
        applyVisibility(count, t);
        return (
          Array.from(t).join() === expectIds(eaten).join() &&
          Array.from(p).join() === expectIds(taken).join() &&
          count.value === eaten.filter((v) => !v).length
        );
      }),
      propConfig("pickup visibility"),
    );
  });

  it("a fresh round shows every item", () => {
    const ids = visibleTreatIndices([false, false, false]);
    expect(Array.from(ids)).toEqual([0, 1, 2]);
    expect(visiblePowerUpIndices([false, false]).length).toBe(2);
  });

  it("an eaten item disappears", () => {
    expect(Array.from(visibleTreatIndices([false, true, false]))).toEqual([0, 2]);
  });

  it("pulse scale is 1 when Reduce_Motion is on and within 1..1.12 otherwise", () => {
    for (let tick = 0; tick < 400; tick += 7) {
      expect(powerUpPulseScale(tick, true)).toBe(1);
      const s = powerUpPulseScale(tick, false);
      expect(s).toBeGreaterThanOrEqual(1);
      expect(s).toBeLessThanOrEqual(1.12);
    }
    expect(powerUpPulseScale(0, false)).toBeCloseTo(1.06, 12);
    expect(powerUpPulseScale(15 * (Math.PI / 2), false)).toBeCloseTo(1.12, 12);
  });
});
