// characters-feel-world task 8.16 (R4): the pure wrap-effect maths. **Validates: Requirement 30**
import { describe, expect, it } from "vitest";
import {
  createPortalFx, detectWraps, endGlowLevel, GLOW_FALL_S, glowAlpha, headingDelta, nearestEnd, PORTAL_GLOW_ALPHA,
  PORTAL_GLOW_MAX_ALPHA, PORTAL_IDLE_LEVEL, portalGlow, recordWraps, SCALE_IN_FROM, SCALE_IN_S, slotScale, WRAP_JUMP_M,
  wrapScaleIn,
} from "../../../game/render/wrap-model";

describe("detectWraps", () => {
  const a = { x: 0, y: 0 };
  it("flags only jumps over 20 m in the same epoch", () => {
    const prev = [a, a, a];
    const cur = [{ x: 0.2, y: 0 }, { x: WRAP_JUMP_M, y: 0 }, { x: 400, y: -30 }];
    expect(detectWraps(prev, cur, true)).toEqual([2]);
    expect(detectWraps(prev, cur, false)).toEqual([]);
    expect(detectWraps(prev, [a, { x: WRAP_JUMP_M + 0.01, y: 0 }, a], true)).toEqual([1]);
  });
});

describe("headingDelta", () => {
  it("is the move for a normal step and zero across a wrap", () => {
    expect(headingDelta({ x: 1, y: 1 }, { x: 3, y: 2 })).toEqual({ x: 2, y: 1 });
    expect(headingDelta({ x: 0, y: 0 }, { x: 300, y: 5 })).toEqual({ x: 0, y: 0 });
  });
});

describe("portalGlow and glowAlpha", () => {
  it("is 1 at the event, falls linearly to idle over 0.35 s, then stays idle", () => {
    expect(GLOW_FALL_S).toBe(0.35);
    expect(portalGlow(0, false)).toBe(1);
    expect(portalGlow(GLOW_FALL_S / 2, false)).toBeCloseTo((1 + PORTAL_IDLE_LEVEL) / 2, 12);
    expect(portalGlow(GLOW_FALL_S, false)).toBe(PORTAL_IDLE_LEVEL);
    expect(portalGlow(5, false)).toBe(PORTAL_IDLE_LEVEL);
    expect(portalGlow(-1, false)).toBe(PORTAL_IDLE_LEVEL);
    expect(portalGlow(Number.NaN, false)).toBe(PORTAL_IDLE_LEVEL);
  });
  it("is constant at idle under Reduce_Motion", () => {
    for (const age of [0, 0.1, 0.34, 1]) expect(portalGlow(age, true)).toBe(PORTAL_IDLE_LEVEL);
  });
  it("maps level to alpha as level x 0.35: idle 0.18, flash peak 0.35, never above 0.35", () => {
    expect(glowAlpha(PORTAL_IDLE_LEVEL)).toBeCloseTo(PORTAL_GLOW_ALPHA, 12);
    expect(glowAlpha(1)).toBe(PORTAL_GLOW_MAX_ALPHA);
    expect(glowAlpha(7)).toBe(PORTAL_GLOW_MAX_ALPHA);
    expect(glowAlpha(-1)).toBe(0);
    for (let age = 0; age <= 0.5; age += 0.01) {
      expect(glowAlpha(portalGlow(age, false))).toBeLessThanOrEqual(0.35);
      expect(glowAlpha(portalGlow(age, false))).toBeGreaterThanOrEqual(PORTAL_GLOW_ALPHA - 1e-12);
    }
  });
});

describe("wrapScaleIn", () => {
  it("grows 0.6 to 1 over 0.15 s, and is always 1 under Reduce_Motion", () => {
    expect(wrapScaleIn(0, false)).toBe(SCALE_IN_FROM);
    expect(SCALE_IN_FROM).toBe(0.6);
    expect(wrapScaleIn(SCALE_IN_S / 2, false)).toBeCloseTo(0.8, 12);
    expect(wrapScaleIn(SCALE_IN_S, false)).toBe(1);
    expect(wrapScaleIn(-0.1, false)).toBe(1);
    for (const age of [0, 0.05, 0.2]) expect(wrapScaleIn(age, true)).toBe(1);
  });
});

describe("recordWraps", () => {
  const ends = [{ x: 0, y: 0 }, { x: 500, y: 10 }];
  it("records exit and entry once per tick and nothing under Reduce_Motion", () => {
    const fx = createPortalFx(ends, 2);
    const prev = [{ x: 1, y: 0 }, { x: 5, y: 5 }];
    const cur = [{ x: 499, y: 10 }, { x: 5, y: 5 }];
    expect(nearestEnd(ends, cur[0]!)).toBe(1);
    recordWraps(fx, [0], prev, cur, 100, 60, false);
    expect(fx.events[0]).toEqual({ tick: 100, startT: 100 / 60, exit: 0, entry: 1 });
    expect(fx.events[1]).toBeNull();
    recordWraps(fx, [0], prev, cur, 100, 60, false); // redraw of the same tick
    expect(fx.events[0]!.startT).toBe(100 / 60);
    expect(endGlowLevel(fx, 0, 100 / 60, false)).toBe(1);
    expect(endGlowLevel(fx, 1, 100 / 60 + 0.1, false)).toBeGreaterThan(PORTAL_IDLE_LEVEL);
    expect(endGlowLevel(fx, 1, 100 / 60 + 0.4, false)).toBe(PORTAL_IDLE_LEVEL);
    expect(slotScale(fx, 0, 100 / 60, false)).toBe(SCALE_IN_FROM);
    expect(slotScale(fx, 1, 100 / 60, false)).toBe(1);
    recordWraps(fx, [0], prev, cur, 101, 60, true);
    expect(fx.events.every((e) => e === null)).toBe(true);
    expect(endGlowLevel(fx, 1, 100 / 60, true)).toBe(PORTAL_IDLE_LEVEL);
  });
});
