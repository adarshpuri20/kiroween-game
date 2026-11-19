// Feature: characters-feel-world, Property 5: animation returns an empty delta under Reduce_Motion; chaseLean is monotone in speed
// Updated on purpose in task 15.5: runPose, idlePose and chaseLean were removed with anim-rig.ts applyAnim. The chase
// lean is now `chasePitch` (gait/body-motion.ts), the same curve times the eased amplitude, so the monotone property
// is checked on it; `caughtPose` keeps the Reduce_Motion rule.
// **Validates: Requirements 4.1, 4.2, 4.3, 4.4**
import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { caughtPose, CHASE_LEAN_MAX, type PoseDelta } from "../../../../game/render3d/characters/anim";
import { chasePitch } from "../../../../game/render3d/characters/gait/body-motion";
import { propConfig } from "../../../support/prop-config";

const tickArb = fc.integer({ min: 0, max: 100000 });
const speedArb = fc.double({ min: 0, max: 200, noNaN: true });
const ampArb = fc.double({ min: 0, max: 1, noNaN: true });

function allFinite(p: PoseDelta): boolean {
  return Object.values(p.boneDeltas).every((d) => Object.values(d).every((v) => Number.isFinite(v)));
}

describe("Feature: characters-feel-world, Property 5: animation returns an empty delta under Reduce_Motion; chaseLean is monotone in speed", () => {
  it("caughtPose returns an empty delta when reduceMotion is true", () => {
    fc.assert(
      fc.property(tickArb, (tick) => {
        expect(caughtPose(tick, true)).toEqual({ boneDeltas: {} });
      }),
      propConfig("empty under reduce motion"),
    );
  });

  it("the chase pitch magnitude is non-decreasing in speed and bounded by 0.26 times the amplitude", () => {
    fc.assert(
      fc.property(speedArb, speedArb, ampArb, (a, b, amp) => {
        const [lo, hi] = a <= b ? [a, b] : [b, a];
        const mLo = Math.abs(chasePitch(lo, amp));
        const mHi = Math.abs(chasePitch(hi, amp));
        expect(mHi).toBeGreaterThanOrEqual(mLo);
        expect(mHi).toBeLessThanOrEqual(CHASE_LEAN_MAX * amp + 1e-12);
        expect(CHASE_LEAN_MAX).toBeCloseTo(0.26, 10);
      }),
      propConfig("chase pitch monotone"),
    );
  });

  it("all outputs are finite and deterministic", () => {
    fc.assert(
      fc.property(tickArb, speedArb, ampArb, fc.boolean(), (tick, speed, amp, rm) => {
        const first = caughtPose(tick, rm);
        expect(allFinite(first)).toBe(true);
        expect(caughtPose(tick, rm)).toEqual(first);
        expect(Object.is(chasePitch(speed, amp), chasePitch(speed, amp))).toBe(true);
      }),
      propConfig("finite and deterministic"),
    );
  });
});
