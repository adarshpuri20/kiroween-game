// Feature: characters-feel-world, Property 54: body motion channels, easing and idle bounds (scene wiring, task 15.5)
// Feature: characters-feel-world, Property 55: turn lean stays inside the heading limits (scene wiring, task 15.5)
// `applyWalk` (gait/walk-apply.ts) on the real rigs: the pose reaches the uniforms and `inner` exactly, the eased
// amplitude moves at most 1/(0.15 x 60) per frame, Reduce_Motion keeps 0.4 times with the tail and ears still, and the
// walk never writes a yaw (root or inner) while the follower's yaw step stays within 15 degrees per frame.
// **Validates: Requirements 38.5, 38.6, 38.7, 38.11, 38.17, 38.19**
import fc from "fast-check";
import { Vector2 } from "three";
import { describe, expect, it } from "vitest";
import { createTravel } from "../../../../../game/render3d/characters/anim-rig";
import { gaitProfile, type GaitActor } from "../../../../../game/render3d/characters/gait/gait-profile";
import { applyWalk, createActorWalk, type ActorWalk } from "../../../../../game/render3d/characters/gait/walk-apply";
import { JOINTS } from "../../../../../game/render3d/characters/joints";
import { createActorRig, type ActorRig } from "../../../../../game/render3d/characters/rig";
import { createGradientMap } from "../../../../../game/render3d/characters/toon";
import { MONSTER_FRONT_YAW } from "../../../../../game/render3d/monster-rigs";
import { propConfig } from "../../../../support/prop-config";
import { ACTOR_SPEEDS, ACTOR_STRIDES, angleGap, JUNCTIONS, sampleTurn, type ActorName } from "../../../../support/turn-sampler";
import { SETS } from "../../../../support/walk-harness";

const ACTORS: GaitActor[] = ["woody", "wolfy", "drac", "mummie", "franky"];
const NAMES: Record<GaitActor, ActorName> = { woody: "Woody", wolfy: "Wolfy", drac: "Drac", mummie: "Mummie", franky: "Franky" };
const shared = { gradientMap: createGradientMap(), viewportCss: new Vector2(1080, 1729) };
const RIGS = new Map<GaitActor, ActorRig>();
function rigOf(a: GaitActor): ActorRig {
  if (!RIGS.has(a)) RIGS.set(a, createActorRig(a, SETS[a], shared, JOINTS[a].fwdZ === 1 ? MONSTER_FRONT_YAW[1]! : 0));
  return RIGS.get(a)!;
}

/** The walk's pose is what reaches the rig, with the model-to-root conversion of the harness. */
function expectWired(w: ActorWalk, rig: ActorRig, factor: number): void {
  const p = w.pose;
  expect(rig.rig.uTwist.value).toBe(p.twist);
  for (let k = 0; k < 4; k++) {
    expect(rig.rig.uLimb.value[k]!.toArray()).toEqual([p.limb[4 * k], p.limb[4 * k + 1], p.limb[4 * k + 2], p.limb[4 * k + 3]]);
  }
  expect(rig.inner.position.x).toBe(0);
  expect(rig.inner.position.y).toBe(p.bobY * factor);
  expect(rig.inner.position.z).toBe(p.shiftZ * factor);
  expect(rig.inner.rotation.x).toBe(p.roll);
  expect(rig.inner.rotation.y).toBe(0);
  expect(rig.inner.rotation.z).toBe(p.pitch);
}

describe("Feature: characters-feel-world, Property 54: body motion channels, easing and idle bounds (scene wiring)", () => {
  it("for any actor, start and stop schedule, factor and Reduce_Motion setting, the pose reaches the rig and eases within the bound", () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...ACTORS), fc.array(fc.integer({ min: 1, max: 40 }), { minLength: 2, maxLength: 6 }),
        fc.double({ min: 1, max: 3, noNaN: true }), fc.boolean(),
        (actor, runs, factor, rm) => {
          const rig = rigOf(actor);
          const w = createActorWalk(actor, SETS[actor]);
          const travel = createTravel(1);
          const v = gaitProfile(actor, "active").refSpeedMps;
          let x = 0, f = 0, go = true, prevAmp = 0;
          for (const n of runs) {
            for (let k = 0; k < n; k++, f++) {
              if (go) x += v / 60;
              applyWalk(w, rig, travel, 0, {
                x, z: 0, yaw: 0, turnYaw: 0, factor, form: "active", held: false, moving: go, reduceMotion: rm, tick: f, tSec: f / 60,
              });
              expectWired(w, rig, factor);
              expect(Math.abs(w.pose.amp - prevAmp)).toBeLessThanOrEqual(1 / (0.15 * 60) + 1e-9);
              prevAmp = w.pose.amp;
              if (rm) {
                expect(w.pose.amp).toBeLessThanOrEqual(0.4 + 1e-12);
                expect([rig.rig.uTail.value, rig.rig.uEar.value]).toEqual([0, 0]);
              }
            }
            go = !go;
          }
        },
      ),
      propConfig("Feature: characters-feel-world, Property 54: body motion channels, easing and idle bounds"),
    );
  });

  it("over one cycle of a steady walk, bob, shift and twist reach non-zero peaks on the rig; Reduce_Motion gives 0.4 times the twist", () => {
    for (const actor of ACTORS) {
      const peaks = (rm: boolean) => {
        const rig = rigOf(actor);
        const w = createActorWalk(actor, SETS[actor]);
        const travel = createTravel(1);
        const p = gaitProfile(actor, "active");
        const v = p.refSpeedMps;
        let x = 0, bob = [Infinity, -Infinity], shift = 0, twist = 0;
        const frames = Math.ceil((p.strideM * 2 * 60) / v) + 60; // warm-up plus two cycles
        for (let f = 0; f < frames; f++) {
          x += v / 60;
          applyWalk(w, rig, travel, 0, { x, z: 0, yaw: 0, turnYaw: 0, factor: 1, form: "active", held: false, moving: true, reduceMotion: rm, tick: f, tSec: f / 60 });
          if (f < 60) continue;
          bob = [Math.min(bob[0]!, rig.inner.position.y), Math.max(bob[1]!, rig.inner.position.y)];
          shift = Math.max(shift, Math.abs(rig.inner.position.z));
          twist = Math.max(twist, Math.abs(rig.rig.uTwist.value));
        }
        return { bob: bob[1]! - bob[0]!, shift, twist };
      };
      const n = peaks(false);
      const r = peaks(true);
      expect(n.bob, actor).toBeGreaterThan(0);
      expect(n.shift, actor).toBeGreaterThan(0);
      expect(n.twist, actor).toBeCloseTo(gaitProfile(actor, "active").twistRad, 2);
      expect(r.twist / n.twist, actor).toBeCloseTo(0.4, 2);
    }
  });
});

describe("Feature: characters-feel-world, Property 55: turn lean stays inside the heading limits (scene wiring)", () => {
  it("for any Turn_Sample, the walk writes no yaw and the follower's yaw step is at most 15 degrees per frame", () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...ACTORS), fc.constantFrom(...JUNCTIONS), fc.double({ min: 0.5, max: 1, noNaN: true }),
        (actor, junction, share) => {
          const name = NAMES[actor];
          const run = sampleTurn(junction, ACTOR_SPEEDS[name] * share, false, actor === "woody", ACTOR_STRIDES[name]);
          const rig = rigOf(actor);
          rig.root.rotation.set(0, 0.123, 0);
          const w = createActorWalk(actor, SETS[actor]);
          const travel = createTravel(1);
          const rollMax = gaitProfile(actor, "active").rollMax;
          let prev = run.samples[0]!.yaw;
          run.samples.forEach((s, f) => {
            applyWalk(w, rig, travel, 0, {
              x: s.x, z: s.z, yaw: s.yaw, turnYaw: s.yaw, factor: 1, form: "active", held: false, moving: true, reduceMotion: false,
              tick: f, tSec: s.t,
            });
            expect(rig.root.rotation.y).toBe(0.123); // the walk never touches the root
            expect(rig.inner.rotation.y).toBe(0); // nor writes a yaw on inner
            expect(Math.abs(rig.inner.rotation.x)).toBeLessThanOrEqual(rollMax + 1e-12); // the turn shows as a lean
            expect((angleGap(s.yaw, prev) * 180) / Math.PI).toBeLessThanOrEqual(15);
            prev = s.yaw;
          });
        },
      ),
      propConfig("Feature: characters-feel-world, Property 55: turn lean stays inside the heading limits"),
    );
  });
});
