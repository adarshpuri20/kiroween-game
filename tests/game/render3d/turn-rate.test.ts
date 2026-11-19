// characters-feel-world task 15.5 (orchestrator decision 2026-11-19): Woody's rendered heading turns slower at a sharp
// corner; every other actor keeps the 14 degree per frame limit. Renderer only.
// **Validates: Requirements 38.1, 38.7, 38.23**
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { MAX_YAW_RATE, smoothFacing, stepMotion, createMotion } from "../../../game/render3d/smooth-motion";
import { SHARP_TURN_RAD, WOODY_SHARP_YAW_RATE, yawRateCap } from "../../../game/render3d/turn-rate";

const DEG = 180 / Math.PI;
const DT = 1 / 60;

describe("yawRateCap", () => {
  it("Woody's sharp-corner rate is 7 degrees per frame and under the 15 degree bound", () => {
    expect(WOODY_SHARP_YAW_RATE * DT * DEG).toBeCloseTo(7, 9);
    expect(WOODY_SHARP_YAW_RATE).toBeLessThan(MAX_YAW_RATE);
  });

  it("only Woody, and only above the sharp gap, gets the lower cap", () => {
    expect(yawRateCap(0, 0, Math.PI / 2)).toBe(WOODY_SHARP_YAW_RATE);
    expect(yawRateCap(0, 0, SHARP_TURN_RAD * 0.99)).toBe(MAX_YAW_RATE);
    for (const slot of [1, 2, 3, 4]) expect(yawRateCap(slot, 0, Math.PI / 2)).toBe(MAX_YAW_RATE);
    // The gap is the shortest way round: 350 degrees away is 10 degrees.
    expect(yawRateCap(0, 0, (350 / DEG))).toBe(MAX_YAW_RATE);
  });

  it("a caller can only lower the follower's cap, never raise it", () => {
    const up = smoothFacing(0, Math.PI / 2, DT, false, 100);
    expect(up * DEG).toBeCloseTo(MAX_YAW_RATE * DT * DEG, 9);
    const slow = smoothFacing(0, Math.PI / 2, DT, false, WOODY_SHARP_YAW_RATE);
    expect(slow * DEG).toBeCloseTo(7, 9);
  });

  it("a 90 degree corner: Woody is within 5 degrees on frame 13 (217 ms), the others on frame 8 (133 ms)", () => {
    const frames = (slot: number): number => {
      let m = stepMotion(createMotion(), { x: 0, y: 0 }, 0, 0, 0, false);
      for (let f = 1; f < 60; f++) {
        m = stepMotion(m, { x: 0, y: 0 }, Math.PI / 2, f * DT, 0, false, yawRateCap(slot, m.yaw, Math.PI / 2));
        if (Math.abs(Math.PI / 2 - m.yaw) * DEG <= 5) return f;
      }
      return Infinity;
    };
    expect(frames(0)).toBe(13);
    expect(frames(1)).toBe(8);
  });

  it("property: every per-frame yaw step stays within the 15 degree bound for any slot and gap", () => {
    fc.assert(fc.property(
      fc.integer({ min: 0, max: 4 }), fc.double({ min: 0, max: 2 * Math.PI, noNaN: true }),
      fc.double({ min: 0, max: 2 * Math.PI, noNaN: true }),
      (slot, yaw, target) => {
        const next = smoothFacing(yaw, target, DT, false, yawRateCap(slot, yaw, target));
        let d = Math.abs(next - yaw) % (2 * Math.PI);
        if (d > Math.PI) d = 2 * Math.PI - d;
        expect(d * DEG).toBeLessThanOrEqual(15);
        if (slot === 0) expect(d * DEG).toBeLessThanOrEqual(14.1);
      },
    ), { numRuns: 200 });
  });
});
