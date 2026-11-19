// Updated on purpose in task 15.5: the swing, bob and lean left pose.ts for the Walk_Pose (gait/), so these tests now
// cover only the tail wag and ear flop that stay here (still 0 under Reduce_Motion, Requirement 4.4 and 38.11).
import { readFileSync } from "node:fs";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { WolfyForm } from "../../../../game/render3d/actors";
import { actorPose, POSE_LIMITS, type ActorKind, type ActorPose } from "../../../../game/render3d/characters/pose";

const KINDS: ActorKind[] = ["woody", "wolfy", "drac", "mummie", "franky"];
const FORMS: WolfyForm[] = ["active", "frightened", "frightenedFlash", "den"];
const fresh = (): ActorPose => ({ tail: 1, ear: 1 });

describe("actorPose", () => {
  it.each(KINDS)("%s: moving and standing stay within maxima", (kind) => {
    const L = POSE_LIMITS[kind];
    const out = fresh();
    for (let t = 0; t < 600; t++) {
      actorPose(out, kind, t, true, false, "active");
      expect(Math.abs(out.tail)).toBeLessThanOrEqual(L.tail + 1e-12);
      expect(Math.abs(out.ear)).toBeLessThanOrEqual(L.ear + 1e-12);
      actorPose(out, kind, t, false, false, "active");
      expect(out.ear).toBe(0);
    }
  });

  it("Woody wags 0.5*sin(tick/4)", () => {
    const out = actorPose(fresh(), "woody", 7, false, false, "active");
    expect(out.tail).toBeCloseTo(0.5 * Math.sin(7 / 4), 12);
  });

  it("only Woody and Wolfy have a tail and ears", () => {
    for (const k of ["drac", "mummie", "franky"] as const) {
      expect(POSE_LIMITS[k].tail).toBe(0);
      expect(POSE_LIMITS[k].ear).toBe(0);
    }
    expect(POSE_LIMITS.woody.tail).toBeGreaterThan(0);
    expect(POSE_LIMITS.wolfy.ear).toBeGreaterThan(0);
  });

  it("returns the same out object", () => {
    const out = fresh();
    expect(actorPose(out, "drac", 3, true, false, "active")).toBe(out);
  });

  it("source has no Math.random or Date", () => {
    const src = readFileSync("game/render3d/characters/pose.ts", "utf8");
    expect(src).not.toMatch(/Math\.random|Date/);
  });

  // Feature: visual-pipeline-characters, Property 5: Motion is zero under Reduce_Motion and bounded otherwise
  // **Validates: Requirements 8.2, 8.3, 8.4, 10.1, 10.2, 10.3**
  it("Property 5: zero under Reduce_Motion, bounded otherwise (actorPose)", () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...KINDS), fc.integer({ min: 0, max: 1_000_000 }), fc.boolean(),
        fc.constantFrom(...FORMS),
        (kind, tick, moving, form) => {
          const z = actorPose(fresh(), kind, tick, moving, true, form);
          expect([z.tail, z.ear].every((v) => Object.is(v, 0))).toBe(true);
          const o = actorPose(fresh(), kind, tick, moving, false, form);
          const L = POSE_LIMITS[kind];
          expect(Math.abs(o.tail)).toBeLessThanOrEqual(L.tail + 1e-12);
          expect(Math.abs(o.ear)).toBeLessThanOrEqual(L.ear + 1e-12);
          // determinism: phase from tick only
          expect(actorPose(fresh(), kind, tick, moving, false, form)).toEqual(o);
        },
      ),
      { numRuns: 200 },
    );
  });
});
