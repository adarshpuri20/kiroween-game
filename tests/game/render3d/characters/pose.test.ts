import { readFileSync } from "node:fs";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { WolfyForm } from "../../../../game/render3d/actors";
import {
  actorPose, POSE_LIMITS, IDLE_BOB, type ActorKind, type ActorPose,
} from "../../../../game/render3d/characters/pose";

const KINDS: ActorKind[] = ["woody", "wolfy", "drac", "mummie", "franky"];
const FORMS: WolfyForm[] = ["active", "frightened", "frightenedFlash", "den"];
const fresh = (): ActorPose => ({ swing: 1, bob: 1, tail: 1, ear: 1, lean: 1 });

describe("actorPose", () => {
  it.each(KINDS)("%s: moving and standing stay within maxima", (kind) => {
    const L = POSE_LIMITS[kind];
    const out = fresh();
    for (let t = 0; t < 600; t++) {
      actorPose(out, kind, t, true, false, "active");
      expect(Math.abs(out.swing)).toBeLessThanOrEqual(L.A + 1e-12);
      expect(Math.abs(out.swing)).toBeLessThanOrEqual(0.5);
      expect(Math.abs(out.tail)).toBeLessThanOrEqual(L.tail + 1e-12);
      expect(out.bob).toBeGreaterThanOrEqual(0);
      expect(out.bob).toBeLessThanOrEqual(L.B + 1e-12);
      actorPose(out, kind, t, false, false, "active");
      expect(out.swing).toBe(0);
      expect(Math.abs(out.bob)).toBeLessThanOrEqual(IDLE_BOB + 1e-12);
    }
  });

  it("Woody wags 0.5*sin(tick/4) and idles with 0.3*sin(tick/12)", () => {
    const out = actorPose(fresh(), "woody", 7, false, false, "active");
    expect(out.tail).toBeCloseTo(0.5 * Math.sin(7 / 4), 12);
    expect(out.bob).toBeCloseTo(0.3 * Math.sin(7 / 12), 12);
  });

  it("Mummie is the slowest and smallest swing", () => {
    for (const k of KINDS) {
      if (k === "mummie") continue;
      expect(POSE_LIMITS.mummie.w).toBeLessThan(POSE_LIMITS[k].w);
      expect(POSE_LIMITS.mummie.A).toBeLessThan(POSE_LIMITS[k].A);
    }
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
          expect([z.swing, z.bob, z.tail, z.ear, z.lean].every((v) => Object.is(v, 0))).toBe(true);
          const o = actorPose(fresh(), kind, tick, moving, false, form);
          const L = POSE_LIMITS[kind];
          expect(Math.abs(o.swing)).toBeLessThanOrEqual(Math.min(L.A, 0.5) + 1e-12);
          expect(Math.abs(o.tail)).toBeLessThanOrEqual(L.tail + 1e-12);
          expect(Math.abs(o.bob)).toBeLessThanOrEqual(Math.max(L.B, IDLE_BOB) + 1e-12);
          // determinism: phase from tick only
          expect(actorPose(fresh(), kind, tick, moving, false, form)).toEqual(o);
        },
      ),
      { numRuns: 200 },
    );
  });
});
