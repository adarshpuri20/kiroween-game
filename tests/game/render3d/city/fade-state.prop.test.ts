import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  FADE_HOLD_S, FADE_IN_S, FADE_MAX_REMOVED, FADE_OUT_S, bayer4, createFadeState, fadeDiscards, stepFade, stepFadeState,
} from "../../../../game/render3d/city/fade-state";
import {
  FADE_FRAGMENT_DECL, fadeDiscardCode, FADE_VERTEX_DECL, FADE_VERTEX_READ,
} from "../../../../game/render3d/fade-material";
import { CITY_WALL_FRAGMENT_SHADER, CITY_WALL_VERTEX_SHADER } from "../../../../game/render3d/wall-shader";
import { propConfig } from "../../../support/prop-config";

const unit = fc.double({ min: 0, max: 1, noNaN: true });
const dt = fc.double({ min: 0, max: 2, noNaN: true });
const target = fc.constantFrom<0 | 1>(0, 1);

describe("fade state", () => {
  // Feature: visual-gothic-tracking, Property 13: Fade state is bounded, monotone and immediate under Reduce_Motion
  // **Validates: Requirements 5.2, 5.3, 5.4, 5.5**
  it("Property 13: stays in [0, 1], moves toward the target, immediate with Reduce_Motion", () => {
    fc.assert(
      fc.property(unit, target, dt, (prev, t, d) => {
        const next = stepFade(prev, t, d, false);
        expect(next).toBeGreaterThanOrEqual(0);
        expect(next).toBeLessThanOrEqual(1);
        if (t === 1) expect(next).toBeGreaterThanOrEqual(prev);
        else expect(next).toBeLessThanOrEqual(prev);
        expect(stepFade(prev, t, d, true)).toBe(t);
      }),
      propConfig("Feature: visual-gothic-tracking, Property 13: Fade state is bounded, monotone and immediate under Reduce_Motion"),
    );
  });

  it("fades in over FADE_IN_S, out over FADE_OUT_S and holds after the last hit", () => {
    expect(stepFade(0, 1, FADE_IN_S, false)).toBeCloseTo(1, 9);
    expect(stepFade(1, 0, FADE_OUT_S, false)).toBeCloseTo(0, 9);
    const st = createFadeState(1);
    const bytes = new Uint8Array(1);
    stepFadeState(st, Uint8Array.of(1), 1, false, bytes);
    expect(bytes[0]).toBeGreaterThan(0);
    stepFadeState(st, Uint8Array.of(0), FADE_HOLD_S / 2, false, bytes);
    expect(st.hold[0]).toBeGreaterThan(0);
    for (let i = 0; i < 40; i++) stepFadeState(st, Uint8Array.of(0), 0.1, false, bytes);
    expect(bytes[0]).toBe(0);
  });

  // Feature: visual-gothic-tracking, Property 14: Dither mask keeps the outline
  // **Validates: Requirements 5.8**
  it("Property 14: edge pixels are never discarded, removal is monotone in fade and bounded", () => {
    fc.assert(
      fc.property(unit, unit, fc.integer({ min: 0, max: 4000 }), fc.integer({ min: 0, max: 4000 }), (a, b, x, y) => {
        expect(fadeDiscards(a, 1, x, y)).toBe(false);
        const [lo, hi] = a <= b ? [a, b] : [b, a];
        if (fadeDiscards(lo, 0, x, y)) expect(fadeDiscards(hi, 0, x, y)).toBe(true);
        expect(fadeDiscards(0, 0, x, y)).toBe(false);
      }),
      propConfig("Feature: visual-gothic-tracking, Property 14: Dither mask keeps the outline"),
    );
    let removed = 0;
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) if (fadeDiscards(1, 0, x, y)) removed++;
    expect(removed / 16).toBeLessThanOrEqual(FADE_MAX_REMOVED + 0.05);
    expect(removed / 16).toBeGreaterThan(0.7);
    expect(bayer4(5, 9)).toBe(bayer4(1, 1));
  });

  // Feature: visual-gothic-tracking, Property 15: Fade and spotlight code leave inputs unchanged (stepFade part)
  // **Validates: Requirements 5.7, 5.10**
  it("Property 15: stepFadeState never writes the occluder input and is deterministic", () => {
    fc.assert(
      fc.property(fc.array(fc.constantFrom(0, 1), { minLength: 1, maxLength: 30 }), dt, fc.boolean(), (occ, d, rm) => {
        const input = Uint8Array.from(occ);
        const copy = Array.from(input);
        const run = (): number[] => {
          const st = createFadeState(input.length);
          const bytes = new Uint8Array(input.length);
          stepFadeState(st, input, d, rm, bytes);
          stepFadeState(st, input, d, rm, bytes);
          return Array.from(bytes);
        };
        expect(run()).toEqual(run());
        expect(Array.from(input)).toEqual(copy);
      }),
      propConfig("Feature: visual-gothic-tracking, Property 15: Fade and spotlight code leave inputs unchanged"),
    );
  });

  it("wall shader and chunks carry the fade code behind USE_FADE", () => {
    expect(FADE_VERTEX_DECL).toContain("uFadeTable");
    expect(FADE_VERTEX_READ).toContain("texelFetch(uFadeTable");
    expect(FADE_FRAGMENT_DECL).toContain("bayer4");
    expect(fadeDiscardCode("e")).toContain("discard");
    expect(CITY_WALL_VERTEX_SHADER).toContain("aBid");
    expect(CITY_WALL_FRAGMENT_SHADER).toContain("bayer4(gl_FragCoord.xy)");
    expect(CITY_WALL_FRAGMENT_SHADER).toContain("USE_FADE");
  });
});
