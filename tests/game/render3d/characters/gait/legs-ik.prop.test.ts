// Feature: characters-feel-world, Properties 51, 52 and 58 (task 15.3): legs alternate and the knee peaks off the
// ground; the IK round-trips and never clamps over a cycle; a foot is always down and Woody trots in diagonal pairs.
// **Validates: Requirements 38.1, 38.2, 38.20, 38.23, 38.27**
import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { swingCount } from "../../../../../game/render3d/characters/gait/gait-phase";
import { GAIT_ACTORS, gaitProfile, type GaitActor } from "../../../../../game/render3d/characters/gait/gait-profile";
import { twoBone, twoBoneFoot } from "../../../../../game/render3d/characters/gait/limb-ik";
import {
  createWalkPose, createWalkState, stepWalkPose, type WalkInput,
} from "../../../../../game/render3d/characters/gait/walk-pose";
import { propConfig } from "../../../../support/prop-config";
import { footWorld, legRigOf } from "../../../../support/walk-harness";

const DT = 1 / 60;
type FormKey = "active" | "frightened";
/** Actor and Form pairs whose part list has contact legs (Drac's came in 15.4; the den Forms have none). */
const LEGGED: [GaitActor, FormKey][] = [];
for (const a of GAIT_ACTORS) for (const f of ["active", "frightened"] as FormKey[]) {
  if (legRigOf(a, f).has[0] === 1) LEGGED.push([a, f]);
}
const leggedArb = fc.constantFrom(...LEGGED);

/** Runs a straight walk and calls `each` per frame after a warm-up; returns nothing. */
function walk(
  actor: GaitActor, form: FormKey, speed: number, factor: number, rm: boolean, frames: number,
  each: (pose: ReturnType<typeof createWalkPose>, clamped: number, x: number) => void,
): void {
  const p = gaitProfile(actor, form);
  const legs = legRigOf(actor, form);
  const s = createWalkState();
  const pose = createWalkPose();
  let x = 0;
  const base: WalkInput = {
    stepM: -1, dtSec: DT, speedMps: 0, factor, yaw: 0, form, held: false, reduceMotion: rm, tick: 0, x: 0, z: 0,
  };
  stepWalkPose(s, p, base, pose, legs);
  for (let k = 1; k <= frames; k++) {
    const step = k > frames - 40 ? 0 : speed * DT; // the last 40 frames are a stop
    x += step;
    stepWalkPose(s, p, { ...base, stepM: step, speedMps: step / DT, tick: k, x }, pose, legs);
    if (k > 30) each(pose, s.plant.clamped, x);
  }
}

describe("Property 52: IK reaches and round-trips", () => {
  it("forward kinematics of the IK angles equals any reachable target within 1e-9", () => {
    const out = new Float64Array(2);
    const foot = new Float64Array(2);
    fc.assert(
      fc.property(
        fc.double({ min: 0.5, max: 6, noNaN: true }), fc.double({ min: 0.5, max: 6, noNaN: true }),
        fc.double({ min: 0.05, max: 0.999, noNaN: true }), fc.double({ min: -Math.PI, max: Math.PI, noNaN: true }),
        (l1, l2, reach, dir) => {
          const lo = Math.abs(l1 - l2) + 1e-6;
          const d = lo + (l1 + l2 - lo) * reach;
          const tf = d * Math.sin(dir);
          const tu = -d * Math.cos(dir);
          expect(twoBone(l1, l2, tf, tu, out)).toBe(0);
          twoBoneFoot(l1, l2, out[0]!, out[1]!, foot);
          expect(Math.abs(foot[0]! - tf)).toBeLessThan(1e-9);
          expect(Math.abs(foot[1]! - tu)).toBeLessThan(1e-9);
        },
      ),
      propConfig("IK round trip"),
    );
  });

  it("never clamps over a full cycle for every legged Form, speed, factor and Reduce_Motion setting", () => {
    fc.assert(
      fc.property(
        leggedArb, fc.double({ min: 10, max: 60, noNaN: true }), fc.double({ min: 1, max: 6.3, noNaN: true }), fc.boolean(),
        ([a, f], speed, factor, rm) => {
          walk(a, f, speed, factor, rm, 200, (pose, clamped) => {
            expect(clamped).toBe(0);
            for (const v of pose.limb) expect(Number.isFinite(v)).toBe(true);
          });
        },
      ),
      propConfig("IK never clamps"),
    );
  });
});

describe("Property 51: legs alternate and the knee peaks off the ground", () => {
  it("has at most one biped leg in swing, and each leg's knee flexion peaks while its foot is in swing", () => {
    for (const [a, f] of LEGGED) {
      const p = gaitProfile(a, f);
      const legs = legRigOf(a, f);
      const peak = [0, 0, 0, 0];
      const peakSwing = [false, false, false, false];
      walk(a, f, p.refSpeedMps, 2, false, 160, (pose) => {
        if (p.contactLimbs === 2) expect(swingCount(p, pose.phase)).toBeLessThanOrEqual(1);
        for (let k = 0; k < p.contactLimbs; k++) {
          if (!legs.has[k] || pose.amp < 0.99) continue;
          const flex = Math.abs(pose.limb[4 * k + 1]!);
          if (flex > peak[k]!) { peak[k] = flex; peakSwing[k] = pose.contact[k] === 0; }
        }
      });
      for (let k = 0; k < p.contactLimbs; k++) if (legs.has[k]) expect(peakSwing[k], `${a} ${f} limb ${k}`).toBe(true);
    }
  });
});

describe("Property 58: a foot is always down, also at speed 0", () => {
  it("keeps every legged actor's feet down by the geometric test (height at most 0.02 L), Woody by a diagonal pair", () => {
    fc.assert(
      fc.property(leggedArb, fc.double({ min: 5, max: 60, noNaN: true }), fc.double({ min: 1, max: 6.3, noNaN: true }), fc.boolean(),
        ([a, f], speed, factor, rm) => {
          const p = gaitProfile(a, f);
          const legs = legRigOf(a, f);
          const w = { x: 0, y: 0, z: 0 };
          walk(a, f, speed, factor, rm, 160, (pose, _c, x) => {
            let down = 0;
            for (let k = 0; k < p.contactLimbs; k++) {
              if (!legs.has[k]) continue;
              footWorld(a, legs, k, pose, factor, x, 0, 0, w);
              const geo = Math.abs(w.y) / factor <= 0.02 * p.legLenM;
              if (pose.contact[k] === 1) expect(geo, `${a} limb ${k} flagged down but off the ground`).toBe(true);
              if (geo) down++;
            }
            expect(down).toBeGreaterThanOrEqual(p.contactLimbs === 4 ? 2 : 1);
            if (p.contactLimbs === 4) {
              expect(pose.contact[0]).toBe(pose.contact[3]);
              expect(pose.contact[1]).toBe(pose.contact[2]);
            }
          });
        }),
      propConfig("foot always down"),
    );
  });
});

describe("Property 56 with foot planting: deterministic and allocation-free", () => {
  const frameArb = fc.record({
    stepM: fc.oneof(fc.double({ min: 0, max: 2, noNaN: true }), fc.constant(-1), fc.constant(0)),
    dtSec: fc.double({ min: 0, max: 0.3, noNaN: true }),
    speedMps: fc.double({ min: 0, max: 60, noNaN: true }),
    factor: fc.double({ min: 1, max: 6.3, noNaN: true }),
    yaw: fc.double({ min: -7, max: 7, noNaN: true }),
    held: fc.boolean(), reduceMotion: fc.boolean(), tick: fc.integer({ min: 0, max: 10000 }),
    x: fc.double({ min: -300, max: 300, noNaN: true }), z: fc.double({ min: -300, max: 300, noNaN: true }),
  });

  it("gives bit-identical limb angles for equal input", () => {
    fc.assert(
      fc.property(leggedArb, fc.array(frameArb, { minLength: 1, maxLength: 60 }), ([a, f], frames) => {
        const run = (): number[] => {
          const p = gaitProfile(a, f);
          const legs = legRigOf(a, f);
          const s = createWalkState();
          const pose = createWalkPose();
          const res: number[] = [];
          for (const fr of frames) {
            stepWalkPose(s, p, { ...fr, form: f }, pose, legs);
            res.push(pose.bobY, ...pose.limb);
          }
          return res;
        };
        const r1 = run();
        expect(run()).toEqual(r1);
        expect(r1.every((v) => Number.isFinite(v))).toBe(true);
      }),
      propConfig("planting determinism"),
    );
  });

  // Median heap growth (bytes) over 9 batches of 50,000 frames. A collection falls inside only a few batches, so the
  // median is the steady per-batch growth: one boxed number (16 bytes) per frame shows as 800 KB.
  function medianGrowth(a: GaitActor, withLegs: boolean): { median: number; all: string } {
    const p = gaitProfile(a, "active");
    const legs = withLegs ? legRigOf(a, "active") : undefined;
    const s = createWalkState();
    const pose = createWalkPose();
    const f: WalkInput = {
      stepM: 0.7, dtSec: DT, speedMps: 42, factor: 2.2, yaw: 0.3, form: "active", held: false, reduceMotion: false, tick: 0, x: 0, z: 0,
    };
    const one = (k: number): void => {
      f.tick = k; f.x = k * 0.6; f.yaw = 0.3 + 0.001 * (k % 100);
      stepWalkPose(s, p, f, pose, legs);
    };
    for (let k = 0; k < 100000; k++) one(k); // warm up the JIT
    const grown: number[] = [];
    for (let b = 0; b < 9; b++) {
      const before = process.memoryUsage().heapUsed;
      for (let k = 0; k < 50000; k++) one(k);
      grown.push(process.memoryUsage().heapUsed - before);
    }
    grown.sort((x, y) => x - y);
    return { median: grown[4]!, all: grown.join(" ") };
  }

  // Scope (orchestrator, 15.3): the planting must add no per-frame allocation over the 15.1 path. The 15.1 path itself
  // was measured at about 40 bytes per frame of boxed numbers (stepWalkPose, bobOffset, breathOffset); recorded for 15.7.
  it("adds no per-frame allocation over the walk without legs (Woody, four limbs; Wolfy, foot links)", () => {
    for (const a of ["woody", "wolfy"] as const) {
      const base = medianGrowth(a, false);
      const planted = medianGrowth(a, true);
      console.log(`ALLOC ${a}: without legs ${(base.median / 50000).toFixed(1)} B/frame, with legs ${(planted.median / 50000).toFixed(1)} B/frame`);
      // 4 bytes per frame of slack: a quarter of one boxed number.
      expect(planted.median - base.median, `${a}: base ${base.all} | legs ${planted.all}`).toBeLessThan(200 * 1024);
    }
  });

});
