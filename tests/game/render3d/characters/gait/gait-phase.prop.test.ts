// Feature: characters-feel-world, Property 49 and 50 and the contact part of 51 and 58
// **Validates: Requirements 38.2, 38.3, 38.4, 38.18, 38.23**
import { describe, expect, it } from "vitest";
import fc from "fast-check";
import {
  advancePhase, cadenceHz, contactCount, frac, GAIT_MAX_STEP_M, isTeleport, limbU, swingCount, writeContacts,
} from "../../../../../game/render3d/characters/gait/gait-phase";
import {
  FRIGHTENED_STRIDE_DIVISOR, GAIT_ACTORS, gaitProfile, type GaitProfile,
} from "../../../../../game/render3d/characters/gait/gait-profile";
import { propConfig } from "../../../../support/prop-config";

const actorArb = fc.constantFrom(...GAIT_ACTORS);
const formArb = fc.constantFrom<"active" | "frightened" | "frightenedFlash" | "den">("active", "frightened", "frightenedFlash", "den");
const profileArb = fc.tuple(actorArb, formArb).map(([a, f]) => gaitProfile(a, f));
const factorArb = fc.double({ min: 1, max: 6.3, noNaN: true });
const lengthsArb = fc.array(fc.double({ min: 0.001, max: 5, noNaN: true }), { minLength: 1, maxLength: 80 });

function run(p: GaitProfile, factor: number, steps: number[]): number {
  let phase = 0;
  for (const s of steps) phase = advancePhase(phase, p, factor, s);
  return phase;
}

/** Splits every length into `n` equal pieces, as a higher frame rate would. */
function split(steps: number[], n: number): number[] {
  const out: number[] = [];
  for (const s of steps) for (let k = 0; k < n; k++) out.push(s / n);
  return out;
}

describe("Property 49: Gait_Phase follows distance with a per-actor stride", () => {
  it("equals path length over S x factor at two frame rates", () => {
    fc.assert(
      fc.property(profileArb, factorArb, lengthsArb, fc.integer({ min: 2, max: 4 }), (p, factor, steps, n) => {
        const total = steps.reduce((a, b) => a + b, 0);
        const expected = total / (p.strideM * factor);
        expect(Math.abs(run(p, factor, steps) - expected)).toBeLessThan(1e-6);
        expect(Math.abs(run(p, factor, split(steps, n)) - expected)).toBeLessThan(1e-6);
      }),
      propConfig("phase follows distance"),
    );
  });

  it("is unchanged by a zero step and by a teleport", () => {
    fc.assert(
      fc.property(profileArb, factorArb, fc.double({ min: 0, max: 50, noNaN: true }), (p, factor, phase) => {
        expect(advancePhase(phase, p, factor, 0)).toBe(phase);
        expect(advancePhase(phase, p, factor, -1)).toBe(phase);
        expect(advancePhase(phase, p, factor, GAIT_MAX_STEP_M + 0.001)).toBe(phase);
        expect(isTeleport(-1)).toBe(true);
        expect(isTeleport(GAIT_MAX_STEP_M)).toBe(false);
      }),
      propConfig("zero step and teleport"),
    );
  });
});

describe("Property 50: stride times cadence equals ground speed", () => {
  it("holds for every actor, Form, speed and factor", () => {
    fc.assert(
      fc.property(profileArb, fc.double({ min: 1, max: 60, noNaN: true }), factorArb, (p, speed, factor) => {
        const product = p.strideM * factor * cadenceHz(p, speed, factor);
        expect(Math.abs(product - speed) / speed).toBeLessThan(0.05);
      }),
      propConfig("stride times cadence"),
    );
  });

  it("raises the frightened cadence by 1.3 at the same speed", () => {
    fc.assert(
      fc.property(actorArb.filter((a) => a !== "woody"), fc.double({ min: 5, max: 50, noNaN: true }), factorArb, (a, v, f) => {
        const ratio = cadenceHz(gaitProfile(a, "frightened"), v, f) / cadenceHz(gaitProfile(a, "active"), v, f);
        expect(ratio).toBeCloseTo(FRIGHTENED_STRIDE_DIVISOR, 9);
      }),
      propConfig("frightened cadence"),
    );
  });
});

describe("Properties 51 and 58: contact windows", () => {
  it("keeps at most one biped leg in swing and at least one foot down for every actor", () => {
    fc.assert(
      fc.property(profileArb, fc.double({ min: 0, max: 100, noNaN: true }), (p, phase) => {
        expect(contactCount(p, phase)).toBeGreaterThanOrEqual(1);
        if (p.contactLimbs === 2) expect(swingCount(p, phase)).toBeLessThanOrEqual(1);
      }),
      propConfig("alternation"),
    );
  });

  it("puts Woody's diagonal pairs together and always keeps a pair down", () => {
    fc.assert(
      fc.property(fc.constantFrom<"active" | "frightened">("active", "frightened"), fc.double({ min: 0, max: 100, noNaN: true }), (f, phase) => {
        const p = gaitProfile("woody", f);
        const c = new Uint8Array(4);
        writeContacts(p, phase, c);
        expect(c[0]).toBe(c[3]);
        expect(c[1]).toBe(c[2]);
        expect(c[0]! + c[1]!).toBeGreaterThanOrEqual(1);
        expect(c[0]! + c[1]! + c[2]! + c[3]!).toBeGreaterThanOrEqual(2);
        expect(frac(limbU(p, 1, phase) - limbU(p, 0, phase))).toBeCloseTo(0.5, 9);
      }),
      propConfig("woody trot"),
    );
  });

  it("finds a phase with no foot down for a synthetic beta below 0.5", () => {
    const bad: GaitProfile = { ...gaitProfile("woody", "active"), beta: 0.4 };
    let zero = false;
    for (let k = 0; k < 100; k++) if (contactCount(bad, k / 100) === 0) zero = true;
    expect(zero).toBe(true);
  });

  it("writes zero contacts for slots that are not contacts (Drac's coat panels)", () => {
    const c = new Uint8Array(4);
    writeContacts(gaitProfile("drac", "active"), 0.1, c);
    expect([c[2], c[3]]).toEqual([0, 0]);
    expect(c[0]).toBe(1);
  });
});
