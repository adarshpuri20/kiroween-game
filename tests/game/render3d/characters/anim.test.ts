// characters-feel-world task 1.9: animation functions; task 15.5 moved the run swing, lean and idle breathing into the
// Walk_Pose (gait/walk-apply.ts). The scene-level walk checks are in gait/walk-scene.test.ts (Properties 54 and 55).
// Updated on purpose in task 15.5: the runPose, chaseLean, idlePose and stepGait tests and the uSwing scene tests are
// removed with those functions; the chase lean curve is now `chasePitch` (gait/body-motion.ts, tested there).
// **Validates: Requirements 4.1, 4.2, 4.3, 4.4**
import { describe, expect, it } from "vitest";
import { caughtPose, IDLE_PERIOD_TICKS } from "../../../../game/render3d/characters/anim";
import { advanceTravel, createTravel, MAX_STEP_M, STRIDE_M } from "../../../../game/render3d/characters/anim-rig";

const EMPTY = { boneDeltas: {} };

describe("anim functions", () => {
  it("exports the idle period", () => {
    expect(IDLE_PERIOD_TICKS).toBe(90);
  });

  it("caughtPose squashes to 0.7 at tick 6, then restores to 1", () => {
    const sx = (t: number) => caughtPose(t, false).boneDeltas.body!.sx!;
    expect(sx(0)).toBe(1);
    expect(sx(3)).toBeCloseTo(0.85, 12);
    expect(sx(6)).toBeCloseTo(0.7, 12);
    expect(sx(12)).toBeGreaterThan(0.7);
    expect(sx(18)).toBe(1);
    expect(sx(100)).toBe(1);
  });

  it("caughtPose returns an empty delta under reduceMotion", () => {
    expect(caughtPose(3, true)).toEqual(EMPTY);
  });

  it("travel adds distance in strides, skips the first sample and ignores teleports", () => {
    const t = createTravel(1);
    expect(advanceTravel(t, 0, 0, 0)).toBe(0);
    expect(advanceTravel(t, 0, STRIDE_M, 0)).toBeCloseTo(1, 12);
    expect(advanceTravel(t, 0, 500, 0)).toBeCloseTo(1, 12);
    expect(t.step[0]).toBe(-1);
  });

  it("stride scales with the actor factor and the per-actor stride", () => {
    const t = createTravel(2);
    advanceTravel(t, 0, 0, 0, 1.4);
    advanceTravel(t, 1, 0, 0, 1, false, 9);
    expect(advanceTravel(t, 0, STRIDE_M * 1.4, 0, 1.4)).toBeCloseTo(1, 12);
    expect(advanceTravel(t, 1, 9, 0, 1, false, 9)).toBeCloseTo(1, 12);
  });

  it("a step of exactly MAX_STEP_M counts, a longer one adds nothing", () => {
    const t = createTravel(1);
    advanceTravel(t, 0, 0, 0);
    expect(advanceTravel(t, 0, MAX_STEP_M, 0)).toBeCloseTo(MAX_STEP_M / STRIDE_M, 12);
    const before = t.cycles[0]!;
    expect(advanceTravel(t, 0, MAX_STEP_M * 3, 0)).toBe(before);
  });

  it("the phase does not reset or dip at a 90 degree turn", () => {
    const t = createTravel(1);
    let last = advanceTravel(t, 0, 0, 0);
    const path: [number, number][] = [];
    for (let i = 1; i <= 10; i++) path.push([i, 0]);
    for (let i = 1; i <= 10; i++) path.push([10, i]);
    for (const [x, z] of path) {
      const p = advanceTravel(t, 0, x, z);
      expect(p - last).toBeCloseTo(1 / STRIDE_M, 12);
      last = p;
    }
    expect(last).toBeCloseTo(20 / STRIDE_M, 12);
  });

  it("adds no cycles under Reduce_Motion but still reports the step (the calmer walk keeps its phase, G.6)", () => {
    const t = createTravel(1);
    advanceTravel(t, 0, 0, 0, 1, true);
    expect(advanceTravel(t, 0, 5, 0, 1, true)).toBe(0);
    expect(t.step[0]).toBe(5);
  });
});
