// Feature: characters-feel-world, Properties 54 and 56 (task 15.1): easing, idle bounds, 0.4 ratio, determinism, no allocation
// **Validates: Requirements 38.3, 38.5, 38.6, 38.11, 38.13, 38.16, 38.17, 38.19**
import { describe, expect, it } from "vitest";
import fc from "fast-check";
import {
  bobOffset, breathOffset, easedAmp, vaultMinOffset, vaultOffset,
} from "../../../../../game/render3d/characters/gait/body-motion";
import { GAIT_ACTORS, gaitProfile, type GaitProfile } from "../../../../../game/render3d/characters/gait/gait-profile";
import {
  createWalkPose, createWalkState, stepWalkPose, type WalkForm, type WalkInput, type WalkPose, type WalkState,
} from "../../../../../game/render3d/characters/gait/walk-pose";
import { propConfig } from "../../../../support/prop-config";

const DT = 1 / 60;
const actorArb = fc.constantFrom(...GAIT_ACTORS);
const profileArb = actorArb.map((a) => gaitProfile(a, "active"));

function input(p: Partial<WalkInput>): WalkInput {
  return {
    stepM: 0, dtSec: DT, speedMps: 0, factor: 2, yaw: 0, form: "active", held: false, reduceMotion: false, tick: 0, ...p,
  };
}

/** One frame of travel at `speed` m/s (ground, world units). */
function moving(speed: number, p: Partial<WalkInput> = {}): WalkInput {
  return input({ stepM: speed * DT, speedMps: speed, ...p });
}

function warm(s: WalkState, p: GaitProfile, out: WalkPose, speed: number, frames: number, extra: Partial<WalkInput> = {}): void {
  stepWalkPose(s, p, input({ stepM: -1, ...extra }), out);
  for (let k = 0; k < frames; k++) stepWalkPose(s, p, moving(speed, extra), out);
}

function cycle(p: GaitProfile, rm: boolean): { bob: number[]; shift: number[]; twist: number[]; secondary: number[] } {
  const s = createWalkState();
  const out = createWalkPose();
  const rec = { bob: [] as number[], shift: [] as number[], twist: [] as number[], secondary: [] as number[] };
  warm(s, p, out, 40, 40, { reduceMotion: rm });
  const start = s.phase;
  let k = 0;
  while (s.phase - start < 1 && k++ < 2000) {
    stepWalkPose(s, p, moving(40, { reduceMotion: rm, factor: 2 }), out);
    rec.bob.push(out.bobY); rec.shift.push(out.shiftZ); rec.twist.push(out.twist); rec.secondary.push(out.secondary);
  }
  return rec;
}
const range = (a: number[]) => Math.max(...a) - Math.min(...a);

describe("Property 54: body motion channels", () => {
  it("reaches a non-zero peak in bob, shift and twist for every actor, and bob never rises above rest", () => {
    for (const a of GAIT_ACTORS) {
      const p = gaitProfile(a, "active");
      const c = cycle(p, false);
      expect(range(c.bob)).toBeGreaterThan(0.1);
      expect(Math.max(...c.bob)).toBeLessThanOrEqual(1e-9);
      expect(Math.max(...c.shift.map(Math.abs))).toBeGreaterThan(0);
      expect(Math.max(...c.twist.map(Math.abs))).toBeGreaterThan(0);
    }
  });

  it("scales every eased channel and the whole bob by exactly 0.4 under Reduce_Motion", () => {
    fc.assert(
      fc.property(profileArb, fc.double({ min: 0, max: 20, noNaN: true }), (p, phase) => {
        // Compare two phases so the constant anchor cancels: differences scale by 0.4.
        const phase2 = phase + 0.37;
        const d = (rm: boolean) => bobOffset(p, phase, easedAmp(1, rm), rm) - bobOffset(p, phase2, easedAmp(1, rm), rm);
        expect(Math.abs(d(true) - 0.4 * d(false))).toBeLessThan(1e-9);
        expect(easedAmp(1, true)).toBeCloseTo(0.4, 12);
      }),
      propConfig("0.4 ratio"),
    );
    for (const a of GAIT_ACTORS) {
      const p = gaitProfile(a, "active");
      const n = cycle(p, false);
      const r = cycle(p, true);
      expect(range(r.bob) / range(n.bob)).toBeCloseTo(0.4, 2);
      expect(range(r.shift) / range(n.shift)).toBeCloseTo(0.4, 2);
      expect(range(r.twist) / range(n.twist)).toBeCloseTo(0.4, 2);
      if (p.secondaryPeak > 0) expect(range(r.secondary) / range(n.secondary)).toBeCloseTo(0.4, 2);
    }
  });

  it("keeps the vault inside [vaultMinOffset, 0]", () => {
    fc.assert(
      fc.property(profileArb, fc.double({ min: 0, max: 50, noNaN: true }), (p, phase) => {
        const v = vaultOffset(p, phase);
        expect(v).toBeLessThanOrEqual(0);
        expect(v).toBeGreaterThanOrEqual(vaultMinOffset(p) - 1e-12);
      }),
      propConfig("vault range"),
    );
  });

  it("changes no eased channel by more than 1/(0.15 x 60) of its amplitude per frame, for any start and stop schedule", () => {
    fc.assert(
      fc.property(profileArb, fc.array(fc.integer({ min: 1, max: 40 }), { minLength: 2, maxLength: 12 }), (p, runs) => {
        const s = createWalkState();
        const out = createWalkPose();
        stepWalkPose(s, p, input({ stepM: -1 }), out);
        let prev = out.amp;
        let go = true;
        for (const n of runs) {
          for (let k = 0; k < n; k++) {
            stepWalkPose(s, p, go ? moving(40) : input({ held: false }), out);
            expect(Math.abs(out.amp - prev)).toBeLessThanOrEqual(1 / (0.15 * 60) + 1e-9);
            prev = out.amp;
          }
          go = !go;
        }
      }),
      propConfig("easing"),
    );
  });

  it("eases to the stop pose in 0.25 s on a held screen and freezes the phase", () => {
    const p = gaitProfile("woody", "active");
    const s = createWalkState();
    const out = createWalkPose();
    warm(s, p, out, 40, 60);
    const phase = s.phase;
    expect(out.amp).toBeCloseTo(1, 9);
    for (let k = 0; k < 16; k++) stepWalkPose(s, p, moving(40, { held: true }), out);
    expect(out.amp).toBeLessThan(1e-9);
    expect(s.phase).toBe(phase);
  });

  it("breathes at most 0.01 of the height with no phase change or limb movement while idle and in the den", () => {
    fc.assert(
      fc.property(profileArb, fc.boolean(), fc.integer({ min: 0, max: 4 }), fc.integer({ min: 0, max: 1000 }), (p, den, slot, tick) => {
        const b = Math.abs(breathOffset(p, den, slot, tick, 1, false));
        expect(b).toBeLessThanOrEqual(0.01 * (den ? p.denHeightM : p.heightM) + 1e-12);
      }),
      propConfig("breathing bound"),
    );
    const p = gaitProfile("mummie", "den");
    const s = createWalkState();
    const out = createWalkPose();
    stepWalkPose(s, p, input({ stepM: -1, form: "den" }), out);
    for (let k = 0; k < 100; k++) stepWalkPose(s, p, input({ form: "den", stepM: 0.5, speedMps: 30, tick: k }), out);
    expect(s.phase).toBe(0);
    expect(out.limb.every((v) => v === 0)).toBe(true);
  });
});

describe("Property 56: determinism and no allocation", () => {
  const formArb = fc.constantFrom<WalkForm>("active", "frightened", "frightenedFlash", "den");
  const frameArb = fc.record({
    stepM: fc.oneof(fc.double({ min: 0, max: 2, noNaN: true }), fc.constant(-1), fc.constant(0)),
    dtSec: fc.double({ min: 0, max: 0.3, noNaN: true }),
    speedMps: fc.double({ min: 0, max: 60, noNaN: true }),
    factor: fc.double({ min: 1, max: 6.3, noNaN: true }),
    yaw: fc.double({ min: -7, max: 7, noNaN: true }),
    form: formArb, held: fc.boolean(), reduceMotion: fc.boolean(), tick: fc.integer({ min: 0, max: 10000 }),
  });

  function runAll(p: GaitProfile, frames: WalkInput[]): number[] {
    const s = createWalkState();
    const out = createWalkPose();
    const res: number[] = [];
    for (const f of frames) {
      stepWalkPose(s, p, f, out);
      res.push(out.bobY, out.shiftZ, out.pitch, out.roll, out.twist, out.secondary, out.clearance, out.phase, out.amp, ...out.contact);
    }
    return res;
  }

  it("gives bit-identical poses for equal input", () => {
    fc.assert(
      fc.property(profileArb, fc.array(frameArb, { minLength: 1, maxLength: 60 }), (p, frames) => {
        const a = runAll(p, frames);
        const b = runAll(p, frames);
        expect(a).toEqual(b);
        expect(a.every((v) => Number.isFinite(v))).toBe(true);
      }),
      propConfig("determinism"),
    );
  });

  // The no-allocation check (Requirement 38.16) is in walk-alloc.test.ts: it needs a file of its own, because the
  // mixed inputs of the tests above change the type feedback V8 optimises on.

  it("re-anchors on a teleport without adding phase and starts at zero turn rate", () => {
    const p = gaitProfile("wolfy", "active");
    const s = createWalkState();
    const out = createWalkPose();
    warm(s, p, out, 40, 30, { yaw: 0.2 });
    const phase = s.phase;
    const epoch = s.epoch;
    stepWalkPose(s, p, moving(40, { stepM: -1, yaw: 2 }), out);
    expect(s.phase).toBe(phase);
    expect(s.epoch).toBe(epoch + 1);
    expect(s.turnRate).toBe(0);
  });
});
