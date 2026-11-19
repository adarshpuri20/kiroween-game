// Feature: characters-feel-world, Property 53 (task 15.3): Foot_Skate within 0.05 x S x factor at three speeds.
// **Validates: Requirements 38.1, 38.10, 38.11, 38.27**
import { describe, expect, it } from "vitest";
import { GAIT_ACTORS, gaitProfile } from "../../../../../game/render3d/characters/gait/gait-profile";
import { legRigOf, PATHS, runSkate, type PathKind } from "../../../../support/walk-harness";

const SPEEDS = [["slow", 0.5], ["normal", 1], ["fast", 1.1]] as const;
/** Actors that have contact legs in the active Form: every actor since task 15.4 gave Drac his legs. */
const WITH_LEGS = GAIT_ACTORS.filter((a) => legRigOf(a, "active").has[0] === 1);

describe("Foot_Skate harness", () => {
  it("every actor has contact legs, Drac's included (task 15.4)", () => {
    expect(WITH_LEGS).toEqual(["woody", "wolfy", "drac", "mummie", "franky"]);
  });

  for (const actor of WITH_LEGS) {
    for (const [name, k] of SPEEDS) {
      for (const rm of [false, true]) {
        it(`${actor} ${name}${rm ? " (Reduce_Motion)" : ""}: straight, start and stop paths stay within tolerance`, () => {
          const v = gaitProfile(actor, "active").refSpeedMps * k;
          const out: string[] = [];
          for (const path of ["straight", "start", "stop"] as PathKind[]) {
            const r = runSkate({ actor, path, speedMps: v, reduceMotion: rm });
            out.push(`${path} ratio ${r.maxRatio.toFixed(3)} h ${r.maxStanceHeight.toFixed(3)} clamps ${r.maxClamped} contacts ${r.contacts}`);
            expect(r.contacts, path).toBeGreaterThanOrEqual(4);
            expect(r.maxRatio, `${actor} ${name} ${path}: ${r.worst}`).toBeLessThanOrEqual(1);
            // A model-flagged stance foot is on the ground by the geometric test too (height at most 0.02 L).
            expect(r.maxStanceHeight, path).toBeLessThanOrEqual(0.02 * gaitProfile(actor, "active").legLenM);
            expect(r.minContacts, path).toBeGreaterThanOrEqual(actor === "woody" ? 2 : 1);
          }
          console.log(`SKATE ${actor} ${name} rm=${rm}: ${out.join(" | ")}`);
        });
      }
    }
  }

  for (const actor of WITH_LEGS) {
    for (const [name, k] of SPEEDS) {
      it(`${actor} ${name}: arc and junction turn report`, () => {
        const v = gaitProfile(actor, "active").refSpeedMps * k;
        for (const path of PATHS.filter((p) => p === "arc" || p === "junction")) {
          const r = runSkate({ actor, path, speedMps: v, seconds: 6 });
          console.log(`TURN ${actor} ${name} ${path}: ratio ${r.maxRatio.toFixed(3)} abd ${r.maxAbduction.toFixed(3)} clamps ${r.maxClamped} ${r.worst}`);
          expect(Number.isFinite(r.maxRatio)).toBe(true);
          expect(r.maxAbduction).toBeLessThanOrEqual(0.5 + 1e-6);
          // Task 15.5: the 90 degree junction no longer skates for any actor. A stance foot the yaw would carry past the
          // abduction clamp takes a turning step (turn-step.ts); the contact rule still holds.
          expect(r.maxRatio, `${actor} ${name} ${path}: ${r.worst}`).toBeLessThanOrEqual(1);
          expect(r.minContacts, `${actor} ${name} ${path}`).toBeGreaterThanOrEqual(actor === "woody" ? 2 : 1);
        }
      });
      it(`${actor} ${name}: junction turn stays within tolerance under Reduce_Motion (snapped yaw)`, () => {
        // (Woody's in-between speeds are covered by the next block.)
        const v = gaitProfile(actor, "active").refSpeedMps * k;
        const r = runSkate({ actor, path: "junction", speedMps: v, seconds: 6, reduceMotion: true });
        expect(r.maxRatio, `${actor} ${name} rm: ${r.worst}`).toBeLessThanOrEqual(1);
        expect(r.minContacts).toBeGreaterThanOrEqual(actor === "woody" ? 2 : 1);
      });
    }
  }

  // Task 15.5 (orchestrator decision 2026-11-19): Woody's rendered heading turns at most 7 degrees per frame at a sharp
  // corner (turn-rate.ts). 8 degrees passed the three bands above but not 0.7 times his speed, so the speeds in
  // between are pinned too.
  it("woody: junction turn within tolerance at speeds between the bands, two feet always down", () => {
    const v0 = gaitProfile("woody", "active").refSpeedMps;
    for (const k of [0.6, 0.7, 0.8, 0.9, 1.05]) {
      const r = runSkate({ actor: "woody", path: "junction", speedMps: v0 * k, seconds: 6 });
      expect(r.maxRatio, `woody ${k}: ${r.worst}`).toBeLessThanOrEqual(1);
      expect(r.minContacts, `woody ${k}`).toBeGreaterThanOrEqual(2);
      // Facing lag: the sim facing jumps 90 degrees at the corner; the drawn heading is within 5 degrees of it after
      // at most 12 frames (200 ms), and the gap never passes the corner itself.
      expect(r.lagFrames, `woody ${k}`).toBeLessThanOrEqual(12);
      expect(r.maxYawLagDeg, `woody ${k}`).toBeLessThanOrEqual(90);
    }
  });
});
