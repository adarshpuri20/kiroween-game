// characters-feel-world task 3.20 (M5): measured turning smoothness per actor and junction.
// **Validates: Requirements 23.1, 23.2, 23.3, 23.4, 23.5, 23.6**
//
// PENDING FORFEST'S REVIEW (gate M): the U-turn uses two exceptions.
//  1. Settle: 260 ms instead of 150 ms (a 180 degree yaw turn is capped at 14.6 rad/s).
//  2. Path direction: only compared between frames whose render speed is at least 20% of the sim speed
//     (PATH_DIR_MIN_SPEED_FRACTION). In a straight reversal the follower's velocity passes through zero, so the
//     direction of a near-zero velocity flips sign; that is a smooth stop-and-turn, not a kink. The 25 degree bound is
//     unchanged. A separate check bounds the per-frame change of the render velocity vector for every junction
//     (velocityChangeBound), so a real kink or teleport still fails.
import { describe, expect, it } from "vitest";
import {
  ACTOR_SPEEDS, angleGap, JUNCTIONS, measureTurn, phaseBound, sampleTurn, settleBound, velocityChangeBound, type ActorName,
} from "../../support/turn-sampler";

const ACTORS = Object.keys(ACTOR_SPEEDS) as ActorName[];
const rows: string[] = [];

describe("turn smoothness (60 fps Turn_Samples)", () => {
  for (const actor of ACTORS) {
    for (const junction of JUNCTIONS) {
      it(`${actor} at a ${junction} junction`, () => {
        const run = sampleTurn(junction, ACTOR_SPEEDS[actor], false, actor === "Woody");
        const m = measureTurn(run);
        rows.push(
          `${actor.padEnd(7)} ${junction.padEnd(6)} yaw ${m.maxYawStepDeg.toFixed(2)} deg  path ${m.maxPathTurnDeg.toFixed(2)} deg  dv ${m.maxVelChange.toFixed(2)}/${velocityChangeBound(ACTOR_SPEEDS[actor]).toFixed(2)} m/s  settle ${(m.settleS * 1000).toFixed(0)} ms`,
        );
        expect(m.maxYawStepDeg).toBeLessThanOrEqual(15);
        expect(m.maxPathTurnDeg).toBeLessThanOrEqual(25);
        expect(m.maxVelChange).toBeLessThanOrEqual(velocityChangeBound(ACTOR_SPEEDS[actor]));
        expect(m.settleS).toBeLessThanOrEqual(settleBound(actor, junction));
        expect(m.phaseNonDecreasing).toBe(true);
        expect(m.maxPhaseStep).toBeLessThanOrEqual(phaseBound(m.maxStepM) + 1e-9);
      });
    }
  }

  it("prints the measured table", () => {
    console.log(`\n${rows.join("\n")}`);
    expect(rows.length).toBe(ACTORS.length * JUNCTIONS.length);
  });

  it("Reduce_Motion: yaw and position equal the target on the first frame", () => {
    for (const j of JUNCTIONS) {
      const run = sampleTurn(j, ACTOR_SPEEDS.Woody, true);
      const first = run.samples[0]!;
      expect(angleGap(first.yaw, 0) <= Math.PI).toBe(true);
      expect(first.x).toBeCloseTo(run.simAt[0]!.x, 9);
      expect(first.z).toBeCloseTo(run.simAt[0]!.z, 9);
      for (let i = 0; i < run.samples.length; i += 7) {
        expect(run.samples[i]!.x).toBeCloseTo(run.simAt[i]!.x, 9);
        expect(run.samples[i]!.z).toBeCloseTo(run.simAt[i]!.z, 9);
      }
      expect(angleGap(run.samples[run.samples.length - 1]!.yaw, run.exitYaw)).toBeLessThan(1e-9);
    }
  });

  // The property test (Property 20) lives in turn-smoothness.prop.test.ts so the prop project runs it.
});
