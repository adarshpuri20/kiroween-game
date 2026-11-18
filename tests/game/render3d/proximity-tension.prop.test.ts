// Feature: characters-feel-world, Properties 6 and 7: proximity tension range, monotonicity and heartbeat bounds
// **Validates: Requirements 9.1, 9.2, 9.3**
import fc from "fast-check";
import { describe, it, expect } from "vitest";
import { proximityTension } from "../../../game/sim/proximity-distance";
import { heartbeatAlpha, tintLevel } from "../../../game/render3d/proximity-tension";
import { propConfig } from "../../support/prop-config";

const num = (min: number, max: number) => fc.double({ min, max, noNaN: true, noDefaultInfinity: true });

describe("proximity tension properties", () => {
  it("Property 6: proximityTension range and monotonicity", () => {
    fc.assert(
      fc.property(
        num(0, 5000),
        num(0, 5000),
        num(0.001, 5000),
        fc.integer({ min: 0, max: 100000 }),
        fc.boolean(),
        (a, b, maxDistM, tick, reduceMotion) => {
          const d1 = Math.min(a, b);
          const d2 = Math.max(a, b);
          const t1 = proximityTension(d1, maxDistM);
          const t2 = proximityTension(d2, maxDistM);
          expect(t1).toBeGreaterThanOrEqual(0);
          expect(t1).toBeLessThanOrEqual(1);
          expect(t2).toBeGreaterThanOrEqual(0);
          expect(t2).toBeLessThanOrEqual(1);
          expect(proximityTension(0, maxDistM)).toBe(1);
          expect(proximityTension(maxDistM, maxDistM)).toBe(0);
          expect(proximityTension(maxDistM + d2, maxDistM)).toBe(0);
          expect(t1).toBeGreaterThanOrEqual(t2);
          const lvl = tintLevel(t1, tick, reduceMotion);
          expect(lvl).toBeGreaterThanOrEqual(0);
          expect(lvl).toBeLessThanOrEqual(t1);
        },
      ),
      propConfig("Feature: characters-feel-world, Property 6: proximityTension range and monotonicity"),
    );
  });

  it("Property 7: heartbeatAlpha bounds and Reduce_Motion", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: -1_000_000, max: 1_000_000 }),
        fc.integer({ min: -1_000_000, max: 1_000_000 }),
        num(0, 1),
        fc.boolean(),
        (tick, otherTick, tension, reduceMotion) => {
          const h = heartbeatAlpha(tick, tension, reduceMotion);
          expect(h).toBeGreaterThanOrEqual(0);
          expect(h).toBeLessThanOrEqual(tension);
          if (reduceMotion || tension === 0) expect(h).toBe(0);
          expect(heartbeatAlpha(tick, 0, reduceMotion)).toBe(0);
          expect(tintLevel(tension, tick, true)).toBe(tintLevel(tension, otherTick, true));
        },
      ),
      propConfig("Feature: characters-feel-world, Property 7: heartbeatAlpha bounds and Reduce_Motion"),
    );
  });
});
