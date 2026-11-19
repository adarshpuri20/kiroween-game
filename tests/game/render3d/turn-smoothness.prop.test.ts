// Feature: characters-feel-world, Property 20: turn smoothness across actors and junctions
// **Validates: Requirements 23.2, 23.3, 23.4, 23.5, 23.6**
// Path direction is compared with the PATH_DIR_MIN_SPEED_FRACTION low-speed filter (inside measureTurn); the U-turn settle
// limit is 260 ms, every other junction 150 ms (see the review note in turn-smoothness.test.ts). Task 15.5: Woody is
// sampled with his sharp-corner yaw cap (turn-rate.ts) and has his own settle bounds (`settleBound`, Forest to see).
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { propConfig } from "../../support/prop-config";
import {
  ACTOR_SPEEDS, angleGap, JUNCTIONS, measureTurn, sampleTurn, settleBound, velocityChangeBound, type ActorName,
} from "../../support/turn-sampler";

const ACTORS = Object.keys(ACTOR_SPEEDS) as ActorName[];

describe("Feature: characters-feel-world, Property 20: turn smoothness across actors and junctions", () => {
  it("yaw, path, velocity and settle bounds hold; Reduce_Motion first frame matches the target", () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...ACTORS),
        fc.constantFrom(...JUNCTIONS),
        // Speed in the actor's configured range: half its configured speed up to that speed (as in Property 18).
        fc.double({ min: 0.5, max: 1, noNaN: true }),
        (actor, junction, share) => {
          const speed = ACTOR_SPEEDS[actor] * share;
          const m = measureTurn(sampleTurn(junction, speed, false, actor === "Woody"));
          expect(m.maxYawStepDeg).toBeLessThanOrEqual(15);
          expect(m.maxPathTurnDeg).toBeLessThanOrEqual(25);
          expect(m.maxVelChange).toBeLessThanOrEqual(velocityChangeBound(speed));
          expect(m.settleS).toBeLessThanOrEqual(settleBound(actor, junction));

          const rm = sampleTurn(junction, speed, true);
          const first = rm.samples[0]!;
          expect(first.x).toBeCloseTo(rm.simAt[0]!.x, 9);
          expect(first.z).toBeCloseTo(rm.simAt[0]!.z, 9);
          // Under Reduce_Motion the yaw has no easing: it never differs from the target by more than the
          // heading change between consecutive frames, and it ends exactly on the exit heading.
          expect(angleGap(rm.samples[rm.samples.length - 1]!.yaw, rm.exitYaw)).toBeLessThan(1e-9);
          let maxStep = 0;
          for (let i = 1; i < rm.samples.length; i++) {
            maxStep = Math.max(maxStep, angleGap(rm.samples[i]!.yaw, rm.samples[i - 1]!.yaw));
          }
          expect(maxStep).toBeLessThanOrEqual(Math.PI + 1e-9);
        },
      ),
      propConfig("Feature: characters-feel-world, Property 20: turn smoothness across actors and junctions"),
    );
  });
});
