// characters-feel-world task 15.3: foot trajectory (G.3) and the leg rig read from the part lists.
// **Validates: Requirements 38.1, 38.2**
import { describe, expect, it } from "vitest";
import {
  liftHeight, stanceOffset, swingForward, swingLateral, swingParam,
} from "../../../../../game/render3d/characters/gait/foot-path";
import { gaitProfile } from "../../../../../game/render3d/characters/gait/gait-profile";
import { legRigOf } from "../../../../support/walk-harness";

describe("foot path", () => {
  it("stance moves the foot back at exactly S per cycle, centred on the hip", () => {
    expect(stanceOffset(9, 0.55, 0)).toBeCloseTo(9 * 0.275, 12);
    expect(stanceOffset(9, 0.55, 0.55)).toBeCloseTo(-9 * 0.275, 12);
    expect(stanceOffset(9, 0.55, 0.3) - stanceOffset(9, 0.55, 0.2)).toBeCloseTo(-0.9, 12);
  });

  it("swing runs from lift-off to touchdown with the stance slope at both ends", () => {
    const S = 10, beta = 0.58;
    const a0 = -beta * S / 2, a1 = beta * S / 2;
    expect(swingForward(a0, a1, S, beta, 0)).toBeCloseTo(a0, 12);
    expect(swingForward(a0, a1, S, beta, 1)).toBeCloseTo(a1, 12);
    const h = 1e-6;
    const slope = (s: number) => (swingForward(a0, a1, S, beta, s + h) - swingForward(a0, a1, S, beta, s - h)) / (2 * h);
    // d/ds of the stance path is -S (1 - beta) per unit of s: the foot lifts and lands at the ground speed.
    expect(slope(h)).toBeCloseTo(-S * (1 - beta), 3);
    expect(slope(1 - h)).toBeCloseTo(-S * (1 - beta), 3);
    expect(swingParam(beta, beta)).toBe(0);
    expect(swingParam(1, beta)).toBe(1);
    expect(swingLateral(1, 3, 0)).toBe(1);
    expect(swingLateral(1, 3, 1)).toBe(3);
  });

  it("lift is 0 with zero slope at both ends and peaks at mid-swing", () => {
    expect(liftHeight(2, 0)).toBe(0);
    expect(liftHeight(2, 1)).toBeCloseTo(0, 12);
    expect(liftHeight(2, 0.5)).toBeCloseTo(2, 12);
    expect(liftHeight(2, 1e-4)).toBeLessThan(1e-6);
  });
});

describe("leg rig from the part lists", () => {
  it("reads Woody's four two-bone legs, Wolfy's foot links, and the bipeds' two legs", () => {
    const w = legRigOf("woody", "active");
    expect(Array.from(w.has)).toEqual([1, 1, 1, 1]);
    for (let k = 0; k < 4; k++) {
      expect(w.thighLen[k]! + w.shinLen[k]!).toBeCloseTo(6.8, 9);
      expect(w.contactU[k]).toBeCloseTo(0, 9);
      expect(w.footLen[k]).toBe(0);
    }
    expect(w.hipF[0]).toBeGreaterThan(0); // slot 0 is front-left
    expect(w.hipF[2]).toBeLessThan(0);
    const f = legRigOf("wolfy", "active");
    expect(Array.from(f.has)).toEqual([1, 1, 0, 0]);
    expect(f.footLen[0]).toBeGreaterThan(0);
    // The authored toe tip rests 0.27 model units above y = 0 (lathe tip); a planted toe stays at that rest height.
    expect(Math.abs(f.contactU[0]!)).toBeLessThan(0.5);
    // Task 15.4: slots 2 and 3 of Mummie (wraps) and Drac (coat panels) are one-bone hem limbs, not contacts.
    const expectedHas = { mummie: [1, 1, 1, 1], franky: [1, 1, 0, 0] } as const;
    for (const a of ["mummie", "franky"] as const) {
      const r = legRigOf(a, "active");
      expect(Array.from(r.has), a).toEqual(expectedHas[a]);
      expect(r.latSign, a).toBe(-1); // authored facing +z
      expect(r.hipLat[0]! * r.latSign).toBeGreaterThan(0); // slot 0 is the left leg
    }
  });

  // Task 15.9 (on purpose): active legs 6 m (were 4 m).
  it("reads Drac's two two-bone legs (6 m active, 2.6 m frightened) and his hem panels as non-contact slots", () => {
    for (const [form, len] of [["active", 6], ["frightened", 2.6]] as const) {
      const r = legRigOf("drac", form);
      expect(Array.from(r.has), form).toEqual([1, 1, 1, 1]);
      expect(gaitProfile("drac", form).contactLimbs).toBe(2);
      for (let k = 0; k < 2; k++) {
        expect(r.thighLen[k]! + r.shinLen[k]!, `${form} ${k}`).toBeCloseTo(len, 9);
        expect(r.hipU[k], `${form} ${k}`).toBeCloseTo(len, 9);
        expect(r.contactU[k]).toBeCloseTo(0, 9);
        expect(r.footLen[k]).toBe(0);
      }
      expect(r.latSign).toBe(-1);
      expect(r.hipLat[0]! * r.latSign).toBeGreaterThan(0); // slot 0 is the left leg
      for (const k of [2, 3]) expect(r.thighLen[k], `panel ${k}`).toBe(0);
    }
  });
});
