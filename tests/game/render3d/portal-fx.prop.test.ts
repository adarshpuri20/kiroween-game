// characters-feel-world task 8.17: Property 33 over the pure wrap-effect functions. **Validates: Requirements 30.1, 30.3**
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  createPortalFx, detectWraps, GLOW_FALL_S, glowAlpha, PORTAL_GLOW_MAX_ALPHA, PORTAL_IDLE_LEVEL, portalGlow,
  recordWraps, SCALE_IN_FROM, SCALE_IN_S, WRAP_JUMP_M, wrapScaleIn,
} from "../../../game/render3d/portal-fx";
import { propConfig } from "../../support/prop-config";

const KEY = "Feature: characters-feel-world, Property 33: wrap detection and effect functions";
const coord = fc.double({ min: -500, max: 500, noNaN: true, noDefaultInfinity: true });
const point = fc.record({ x: coord, y: coord });
const age = fc.double({ min: 0, max: 5, noNaN: true, noDefaultInfinity: true });

describe("Property 33: wrap detection and effect functions", () => {
  it("a jump over WRAP_JUMP_M records exit at the previous position and entry at the current one, otherwise none", () => {
    fc.assert(
      fc.property(point, point, fc.integer({ min: 0, max: 100000 }), (prev, cur, tick) => {
        const jumped = Math.hypot(cur.x - prev.x, cur.y - prev.y) > WRAP_JUMP_M;
        const wrapped = detectWraps([prev], [cur], true);
        expect(wrapped).toEqual(jumped ? [0] : []);
        const fx = createPortalFx([prev, cur], 1);
        recordWraps(fx, wrapped, [prev], [cur], tick, 60, false);
        if (jumped) expect(fx.events[0]).toEqual({ tick, startT: tick / 60, exit: 0, entry: 1 });
        else expect(fx.events[0]).toBeNull();
        expect(detectWraps([prev], [cur], false)).toEqual([]);
      }),
      propConfig(KEY),
    );
  });

  it("portalGlow stays in [idle, 1], is 1 at age 0, never rises, is idle by 0.35 s and constant under Reduce_Motion", () => {
    fc.assert(
      fc.property(age, age, (a, b) => {
        const [lo, hi] = a <= b ? [a, b] : [b, a];
        const g = portalGlow(lo, false);
        expect(g).toBeGreaterThanOrEqual(PORTAL_IDLE_LEVEL);
        expect(g).toBeLessThanOrEqual(1);
        expect(portalGlow(hi, false)).toBeLessThanOrEqual(g);
        expect(portalGlow(GLOW_FALL_S + hi, false)).toBe(PORTAL_IDLE_LEVEL);
        expect(portalGlow(a, true)).toBe(PORTAL_IDLE_LEVEL);
      }),
      propConfig(KEY),
    );
    expect(portalGlow(0, false)).toBe(1);
  });

  it("wrapScaleIn stays in [0.6, 1], never shrinks, is 1 by 0.15 s and 1 under Reduce_Motion", () => {
    fc.assert(
      fc.property(age, age, (a, b) => {
        const [lo, hi] = a <= b ? [a, b] : [b, a];
        const s = wrapScaleIn(lo, false);
        expect(s).toBeGreaterThanOrEqual(SCALE_IN_FROM);
        expect(s).toBeLessThanOrEqual(1);
        expect(wrapScaleIn(hi, false)).toBeGreaterThanOrEqual(s);
        expect(wrapScaleIn(SCALE_IN_S + hi, false)).toBe(1);
        expect(wrapScaleIn(a, true)).toBe(1);
      }),
      propConfig(KEY),
    );
  });

  it("glowAlpha is at most 0.35 for any level in [0, 1]", () => {
    fc.assert(
      fc.property(fc.double({ min: 0, max: 1, noNaN: true }), (level) => {
        const a = glowAlpha(level);
        expect(a).toBeGreaterThanOrEqual(0);
        expect(a).toBeLessThanOrEqual(PORTAL_GLOW_MAX_ALPHA);
      }),
      propConfig(KEY),
    );
  });
});
