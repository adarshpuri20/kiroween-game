// Feature: characters-feel-world, Property 5: animation returns an empty delta under Reduce_Motion; chaseLean is monotone in speed
// **Validates: Requirements 4.1, 4.2, 4.3, 4.4**
import { describe, expect, it } from "vitest";
import fc from "fast-check";
import {
  caughtPose, chaseLean, CHASE_LEAN_MAX, idlePose, runPose, type PoseDelta,
} from "../../../../game/render3d/characters/anim";
import { propConfig } from "../../../support/prop-config";

const tickArb = fc.integer({ min: 0, max: 100000 });
const slotArb = fc.integer({ min: 0, max: 4 });
const phaseArb = fc.double({ min: 0, max: 1000, noNaN: true });
const speedArb = fc.double({ min: 0, max: 200, noNaN: true });

function allFinite(p: PoseDelta): boolean {
  return Object.values(p.boneDeltas).every((d) => Object.values(d).every((v) => Number.isFinite(v)));
}

describe("Feature: characters-feel-world, Property 5: animation returns an empty delta under Reduce_Motion; chaseLean is monotone in speed", () => {
  it("returns an empty delta for every function when reduceMotion is true", () => {
    fc.assert(
      fc.property(tickArb, phaseArb, slotArb, speedArb, (tick, phase, slot, speed) => {
        const empty = { boneDeltas: {} };
        expect(idlePose(tick, slot, true)).toEqual(empty);
        expect(runPose(phase, slot, speed, true)).toEqual(empty);
        expect(chaseLean(speed, true)).toEqual(empty);
        expect(caughtPose(tick, true)).toEqual(empty);
      }),
      propConfig("empty under reduce motion"),
    );
  });

  it("chaseLean magnitude is non-decreasing in speed and bounded by 0.26", () => {
    fc.assert(
      fc.property(speedArb, speedArb, (a, b) => {
        const [lo, hi] = a <= b ? [a, b] : [b, a];
        const mLo = Math.abs(chaseLean(lo, false).boneDeltas.body?.rz ?? 0);
        const mHi = Math.abs(chaseLean(hi, false).boneDeltas.body?.rz ?? 0);
        expect(mHi).toBeGreaterThanOrEqual(mLo);
        expect(mHi).toBeLessThanOrEqual(CHASE_LEAN_MAX);
        expect(CHASE_LEAN_MAX).toBeCloseTo(0.26, 10);
      }),
      propConfig("chaseLean monotone"),
    );
  });

  it("all outputs are finite and deterministic", () => {
    fc.assert(
      fc.property(tickArb, phaseArb, slotArb, speedArb, fc.boolean(), (tick, phase, slot, speed, rm) => {
        const outs = (): PoseDelta[] => [
          idlePose(tick, slot, rm), runPose(phase, slot, speed, rm), chaseLean(speed, rm), caughtPose(tick, rm),
        ];
        const first = outs();
        for (const p of first) expect(allFinite(p)).toBe(true);
        expect(outs()).toEqual(first);
      }),
      propConfig("finite and deterministic"),
    );
  });
});
