// Feature: characters-feel-world, task 15.1: Gait_Profile table (G.5)
// **Validates: Requirements 38.4, 38.8, 38.17, 38.18, 38.23**
import { describe, expect, it } from "vitest";
import { GAIT_MAX_DT_S, GAIT_MAX_STEP_M } from "../../../../../game/render3d/characters/gait/gait-phase";
import {
  BREATH_FRAC, BREATH_MAX_FRAC, FRIGHTENED_STRIDE_DIVISOR, GAIT_ACTORS, gaitProfile, referenceCadenceHz,
} from "../../../../../game/render3d/characters/gait/gait-profile";
import { MAX_GAIT_DT_S, MAX_STEP_M, STRIDE_M } from "../../../../../game/render3d/characters/anim-rig";
import { HEIGHTS_M } from "../../../../../game/render3d/footprint-table";
import { WOODY_HEIGHT_M } from "../../../../../game/render3d/characters/woody";
import { vaultMinOffset } from "../../../../../game/render3d/characters/gait/body-motion";

describe("Gait_Profile table", () => {
  it("keeps the pure constants equal to the anim-rig ones", () => {
    expect(GAIT_MAX_STEP_M).toBe(MAX_STEP_M);
    expect(GAIT_MAX_DT_S).toBe(MAX_GAIT_DT_S);
    expect(STRIDE_M).toBe(10);
  });

  it("gives no two actors the same (stride, cadence, bounce) triple", () => {
    const seen = new Set<string>();
    for (const a of GAIT_ACTORS) {
      const p = gaitProfile(a, "active");
      seen.add(`${p.strideM}|${referenceCadenceHz(p).toFixed(3)}|${p.bounce}`);
    }
    expect(seen.size).toBe(GAIT_ACTORS.length);
  });

  it("matches the G.5 stride, duty factor and bounce values", () => {
    const row = (a: (typeof GAIT_ACTORS)[number]) => {
      const p = gaitProfile(a, "active");
      return [p.strideM, p.beta, p.bounce];
    };
    expect(row("woody")).toEqual([9, 0.55, 0.05]);
    expect(row("wolfy")).toEqual([14, 0.5, 0.04]);
    // Task 15.9 (on purpose): Drac's legs 4 to 6 m, bounce 0.17 L to 0.115 L (same 0.69 model-unit bob).
    expect(row("drac")).toEqual([8, 0.5, 0.115]);
    expect(row("mummie")).toEqual([7, 0.5, 0.095]);
    expect(row("franky")).toEqual([10, 0.58, 0.06]);
  });

  it("has beta of at least 0.5, shift of at most 0.015 and a reachable vault in every row", () => {
    for (const a of GAIT_ACTORS) {
      for (const f of ["active", "frightened"] as const) {
        const p = gaitProfile(a, f);
        expect(p.beta).toBeGreaterThanOrEqual(0.5);
        expect(p.shift).toBeLessThanOrEqual(0.015);
        const reach = 0.97 * p.legLenM;
        expect((p.beta * p.strideM) / 2).toBeLessThan(reach * 0.9);
        expect(vaultMinOffset(p)).toBeLessThanOrEqual(0);
      }
    }
  });

  it("divides the frightened stride by 1.3 and keeps Woody's row", () => {
    for (const a of GAIT_ACTORS) {
      const n = gaitProfile(a, "active");
      const f = gaitProfile(a, "frightenedFlash");
      if (a === "woody") expect(f).toBe(n);
      else expect(f.strideM).toBeCloseTo(n.strideM / FRIGHTENED_STRIDE_DIVISOR, 12);
    }
  });

  it("uses the frozen heights and the diagonal and left-right leg order", () => {
    expect(gaitProfile("woody", "active").heightM).toBe(WOODY_HEIGHT_M);
    ["wolfy", "drac", "mummie", "franky"].forEach((a, k) => {
      expect(gaitProfile(a as "wolfy", "active").heightM).toBe(HEIGHTS_M[k]);
    });
    expect(gaitProfile("woody", "active").offsets).toEqual([0, 0.5, 0.5, 0]);
    expect(gaitProfile("woody", "active").contactLimbs).toBe(4);
    for (const a of ["wolfy", "drac", "mummie", "franky"] as const) {
      const p = gaitProfile(a, "active");
      expect([p.contactLimbs, p.offsets[0], p.offsets[1]]).toEqual([2, 0, 0.5]);
    }
  });

  it("keeps breathing under 0.01 of the height in every Form", () => {
    expect(BREATH_FRAC).toBeLessThanOrEqual(BREATH_MAX_FRAC);
  });
});
