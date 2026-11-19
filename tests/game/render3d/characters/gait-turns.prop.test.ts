// Feature: characters-feel-world, Property 18: gait continuity through turns
// Updated on purpose in task 15.5 (design G.8): each actor runs with its own Gait_Profile stride instead of STRIDE_M,
// and Woody with his sharp-corner yaw cap, as in the scene.
// **Validates: Requirements 22.2, 22.3**
import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { propConfig } from "../../../support/prop-config";
import {
  ACTOR_SPEEDS, ACTOR_STRIDES, JUNCTIONS, measureTurn, phaseBound, sampleTurn, type ActorName,
} from "../../../support/turn-sampler";

const ACTORS = Object.keys(ACTOR_SPEEDS) as ActorName[];

describe("Feature: characters-feel-world, Property 18: gait continuity through turns", () => {
  it("phase is non-decreasing, never resets, and each frame adds at most maxStep / the actor's stride", () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...ACTORS),
        fc.constantFrom(...JUNCTIONS),
        fc.double({ min: 0.5, max: 1, noNaN: true }),
        (actor, junction, share) => {
          // Speed in the actor's configured range: from half its configured speed up to that speed.
          const speed = ACTOR_SPEEDS[actor] * share;
          const stride = ACTOR_STRIDES[actor];
          const run = sampleTurn(junction, speed, false, actor === "Woody", stride);
          const m = measureTurn(run);
          expect(m.phaseNonDecreasing).toBe(true);
          expect(m.maxPhaseStep).toBeLessThanOrEqual(phaseBound(m.maxStepM, stride) + 1e-9);
          const first = run.samples[0]!.phase;
          const last = run.samples[run.samples.length - 1]!.phase;
          expect(last).toBeGreaterThanOrEqual(first);
          expect(last).toBeGreaterThan(0); // the phase advanced through the turn instead of resetting to 0
        },
      ),
      propConfig("Feature: characters-feel-world, Property 18: gait continuity through turns"),
    );
  });
});
