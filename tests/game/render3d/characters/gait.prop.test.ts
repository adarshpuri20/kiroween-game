// Feature: characters-feel-world, Property 17: gait phase follows distance, not frame rate
// **Validates: Requirements 22.1, 22.6**
import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { Vector2 } from "three";
import { advanceTravel, createTravel, MAX_STEP_M, STRIDE_M } from "../../../../game/render3d/characters/anim-rig";
import { createActorRig, type ActorRig } from "../../../../game/render3d/characters/rig";
import { createGradientMap } from "../../../../game/render3d/characters/toon";
import { easeToward } from "../../../../game/render3d/characters/gait/body-motion";
import { EASE_S, type GaitActor } from "../../../../game/render3d/characters/gait/gait-profile";
import { applyWalk, createActorWalk } from "../../../../game/render3d/characters/gait/walk-apply";
import { SETS } from "../../../support/walk-harness";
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

// Updated on purpose in task 15.5: `stepGait` (exponential, tau 0.08 s) and `writePose` are gone. The blend is the
// Walk_Pose blend `easeToward` (linear over EASE_S = 0.25 s, design G.4), and Reduce_Motion keeps the calmer 0.4 walk
// (Requirement 4.4 and 38.11) instead of a zero blend.
describe("Feature: characters-feel-world, Property 19: gait blend bounds and Reduce_Motion", () => {
  // **Validates: Requirements 22.2, 22.5, 38.6, 38.11**
  it("the walk blend stays in [0, 1], moves toward the target, and covers at most dt / EASE_S per frame", () => {
    fc.assert(
      fc.property(
        fc.double({ min: 0, max: 1, noNaN: true }),
        fc.constantFrom(0, 1),
        fc.double({ min: 1e-6, max: 1, noNaN: true }),
        (start, target, dt) => {
          const next = easeToward(start, target, dt);
          const gap = target - start;
          expect(next).toBeGreaterThanOrEqual(0);
          expect(next).toBeLessThanOrEqual(1);
          expect((next - start) * gap).toBeGreaterThanOrEqual(-1e-9);
          expect(Math.abs(next - start)).toBeLessThanOrEqual(dt / EASE_S + 1e-9);
          expect(Math.abs(target - next)).toBeLessThanOrEqual(Math.abs(gap) + 1e-9);
        },
      ),
      propConfig("Feature: characters-feel-world, Property 19: gait blend bounds and Reduce_Motion"),
    );
  });

  it("under Reduce_Motion the travel cycles do not advance, the walk keeps its phase and its amplitude is at most 0.4", () => {
    const rigs = new Map<GaitActor, ActorRig>();
    const rigOf = (kind: GaitActor): ActorRig => {
      if (!rigs.has(kind)) rigs.set(kind, createActorRig(kind, SETS[kind], { gradientMap: createGradientMap(), viewportCss: new Vector2(1080, 1729) }));
      return rigs.get(kind)!;
    };
    fc.assert(
      fc.property(
        fc.array(pointArb, { minLength: 2, maxLength: 8 }),
        fc.double({ min: 1, max: 3, noNaN: true }),
        fc.constantFrom<GaitActor>("woody", "wolfy", "drac", "mummie", "franky"),
        (path, factor, kind) => {
          const travel = createTravel(1);
          const walk = createActorWalk(kind, SETS[kind]);
          const rig = rigOf(kind);
          const pts = sample(path, 40, 60);
          pts.forEach((p, i) => {
            applyWalk(walk, rig, travel, 0, {
              x: p.x, z: p.z, yaw: 0, turnYaw: 0, factor, form: "active", held: false, moving: true, reduceMotion: true,
              tick: i, tSec: i / 60,
            });
            expect(walk.pose.amp).toBeLessThanOrEqual(0.4 + 1e-12);
            expect(rig.rig.uTail.value).toBe(0);
            expect(rig.rig.uEar.value).toBe(0);
          });
          expect(travel.cycles[0]).toBe(0);
          const walked = length(pts);
          if (walked > 1) expect(walk.state.phase).toBeGreaterThan(0);
        },
      ),
      propConfig("Feature: characters-feel-world, Property 19: gait blend bounds and Reduce_Motion"),
    );
  });
});
