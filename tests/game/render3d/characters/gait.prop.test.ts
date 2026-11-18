// Feature: characters-feel-world, Property 17: gait phase follows distance, not frame rate
// **Validates: Requirements 22.1, 22.6**
import { describe, expect, it } from "vitest";
import fc from "fast-check";
import {
  advanceTravel, createTravel, GAIT_TAU_S, MAX_STEP_M, STRIDE_M, stepGait, writePose,
} from "../../../../game/render3d/characters/anim-rig";
import type { ActorRig } from "../../../../game/render3d/characters/rig";
import type { ActorPose } from "../../../../game/render3d/characters/pose";
import { propConfig } from "../../../support/prop-config";

type Pt = { x: number; z: number };

const pointArb = fc.record({
  x: fc.double({ min: -100, max: 100, noNaN: true }),
  z: fc.double({ min: -100, max: 100, noNaN: true }),
});

/** Samples a polyline at a constant speed (m/s) and frame rate. Every vertex is a sample, so no corner is cut. */
function sample(path: Pt[], speed: number, fps: number): Pt[] {
  const maxStep = speed / fps;
  const out: Pt[] = [path[0]!];
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1]!;
    const b = path[i]!;
    const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / maxStep));
    for (let k = 1; k <= n; k++) out.push({ x: a.x + ((b.x - a.x) * k) / n, z: a.z + ((b.z - a.z) * k) / n });
  }
  return out;
}

function phaseOf(samples: Pt[], factor: number): number {
  const t = createTravel(1);
  let phase = 0;
  for (const p of samples) phase = advanceTravel(t, 0, p.x, p.z, factor);
  return phase;
}

function length(path: Pt[]): number {
  let l = 0;
  for (let i = 1; i < path.length; i++) l += Math.hypot(path[i]!.x - path[i - 1]!.x, path[i]!.z - path[i - 1]!.z);
  return l;
}

describe("Feature: characters-feel-world, Property 17: gait phase follows distance, not frame rate", () => {
  it("gives the same phase at two frame rates, equal to path length / (STRIDE_M * factor)", () => {
    fc.assert(
      fc.property(
        fc.array(pointArb, { minLength: 2, maxLength: 8 }),
        fc.double({ min: 1, max: 3, noNaN: true }),
        fc.integer({ min: 20, max: 240 }),
        fc.integer({ min: 20, max: 240 }),
        fc.double({ min: 1, max: 15, noNaN: true }),
        (path, factor, fpsA, fpsB, speed) => {
          // The slower rate still keeps every step below MAX_STEP_M (speed / fps <= 0.75 m).
          expect(speed / Math.min(fpsA, fpsB)).toBeLessThan(MAX_STEP_M);
          const a = phaseOf(sample(path, speed, fpsA), factor);
          const b = phaseOf(sample(path, speed, fpsB), factor);
          const expected = length(path) / (STRIDE_M * factor);
          expect(Math.abs(a - b)).toBeLessThanOrEqual(1e-6);
          expect(Math.abs(a - expected)).toBeLessThanOrEqual(1e-6);
        },
      ),
      propConfig("Feature: characters-feel-world, Property 17: gait phase follows distance, not frame rate"),
    );
  });

  it("adds nothing for a single step longer than MAX_STEP_M", () => {
    fc.assert(
      fc.property(
        pointArb,
        fc.double({ min: 0, max: Math.PI * 2, noNaN: true }),
        fc.double({ min: 0.001, max: 500, noNaN: true }),
        fc.double({ min: 1, max: 3, noNaN: true }),
        (start, angle, extra, factor) => {
          const d = MAX_STEP_M + extra;
          const t = createTravel(1);
          advanceTravel(t, 0, start.x, start.z, factor);
          const phase = advanceTravel(t, 0, start.x + Math.cos(angle) * d, start.z + Math.sin(angle) * d, factor);
          expect(phase).toBe(0);
        },
      ),
      propConfig("Feature: characters-feel-world, Property 17: gait phase follows distance, not frame rate"),
    );
  });
});

/** Only the fields `writePose` touches. The pose maths itself is the real code. */
function rigStub(): ActorRig {
  const u = () => ({ value: 0 });
  return {
    rig: { uSwing: u(), uTail: u(), uEar: u() },
    inner: { position: { y: 0 }, rotation: { z: 0 } },
  } as unknown as ActorRig;
}

describe("Feature: characters-feel-world, Property 19: gait blend bounds and Reduce_Motion", () => {
  // **Validates: Requirements 22.2, 22.5**
  it("stepGait stays in [0, 1], moves toward the target, and covers at most 1 - exp(-dt / GAIT_TAU_S) of the gap", () => {
    fc.assert(
      fc.property(
        fc.double({ min: 0, max: 1, noNaN: true }),
        fc.constantFrom(0, 1),
        fc.double({ min: 1e-6, max: 1, noNaN: true }),
        (start, target, dt) => {
          const next = stepGait(start, target, dt);
          const gap = target - start;
          const frac = 1 - Math.exp(-dt / GAIT_TAU_S);
          expect(next).toBeGreaterThanOrEqual(0);
          expect(next).toBeLessThanOrEqual(1);
          // Moves toward the target (never away), never past it.
          expect((next - start) * gap).toBeGreaterThanOrEqual(-1e-9);
          expect(Math.abs(next - start)).toBeLessThanOrEqual(Math.abs(gap) * frac + 1e-9);
          expect(Math.abs(target - next)).toBeLessThanOrEqual(Math.abs(gap) + 1e-9);
        },
      ),
      propConfig("Feature: characters-feel-world, Property 19: gait blend bounds and Reduce_Motion"),
    );
  });

  it("under Reduce_Motion the travel phase does not advance and the blend is 0", () => {
    fc.assert(
      fc.property(
        fc.array(pointArb, { minLength: 2, maxLength: 8 }),
        fc.double({ min: 0, max: 1, noNaN: true }),
        fc.double({ min: 1, max: 3, noNaN: true }),
        fc.constantFrom("woody", "wolfy", "drac", "mummie", "franky"),
        (path, startGait, factor, kind) => {
          const travel = createTravel(1);
          travel.gait[0] = startGait;
          travel.speed[0] = 5;
          const rig = rigStub();
          const scratch: ActorPose = { swing: 0, bob: 0, tail: 0, ear: 0, lean: 0 };
          path.forEach((p, i) => {
            writePose(rig, scratch, travel, kind, 0, i, {
              moving: true, reduceMotion: true, form: "active", x: p.x, z: p.z, factor, tSec: i * 0.016,
            });
          });
          expect(travel.cycles[0]).toBe(0);
          expect(travel.gait[0]).toBe(0);
          expect(travel.speed[0]).toBe(0);
        },
      ),
      propConfig("Feature: characters-feel-world, Property 19: gait blend bounds and Reduce_Motion"),
    );
  });
});
