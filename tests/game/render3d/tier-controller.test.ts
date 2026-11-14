// Feature: visual-pipeline-characters, task 1.3: TierController (Tier_Probe state machine).
// **Validates: Requirements 3.1, 3.2, 3.6, 3.7, 3.10**
import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  PROBE_MAX_SAMPLES,
  createTierController,
} from "../../../game/render3d/quality/tier-controller";
import { selectTier, type QualityTier } from "../../../game/render3d/quality/tier-selector";

function clock() {
  let t = 1000;
  return { now: () => t, set: (v: number) => (t = v), advance: (d: number) => (t += d) };
}

describe("TierController", () => {
  it("is high and probing until exactly 2000 ms after the round start", () => {
    const c = clock();
    const tc = createTierController({ override: null, nowMs: c.now });
    tc.onRoundStart();
    for (let i = 0; i < 20; i++) tc.onFrame(30);
    c.advance(1999);
    expect(tc.onFrame(30)).toBe("high");
    expect(tc.probing).toBe(true);
    c.advance(1);
    expect(tc.onFrame(30)).toBe("low");
    expect(tc.probing).toBe(false);
  });

  it("gives medium when fewer than 10 frames were sampled", () => {
    const c = clock();
    const tc = createTierController({ override: null, nowMs: c.now });
    tc.onRoundStart();
    for (let i = 0; i < 8; i++) tc.onFrame(1);
    c.advance(2000);
    expect(tc.onFrame(1)).toBe("medium"); // 9 samples
  });

  it("collects at most 512 samples", () => {
    const c = clock();
    const tc = createTierController({ override: null, nowMs: c.now });
    tc.onRoundStart();
    for (let i = 0; i < PROBE_MAX_SAMPLES; i++) tc.onFrame(1);
    for (let i = 0; i < 100; i++) tc.onFrame(100); // ignored: buffer is full
    c.advance(2000);
    expect(tc.onFrame(100)).toBe("high");
  });

  it("restarts the probe on the second round", () => {
    const c = clock();
    const tc = createTierController({ override: null, nowMs: c.now });
    tc.onRoundStart();
    for (let i = 0; i < 12; i++) tc.onFrame(40);
    c.advance(2000);
    expect(tc.onFrame(40)).toBe("low");
    tc.onRoundStart();
    expect(tc.probing).toBe(true);
    expect(tc.tier).toBe("high");
    for (let i = 0; i < 12; i++) tc.onFrame(5);
    c.advance(2000);
    expect(tc.onFrame(5)).toBe("high");
    expect(tc.probing).toBe(false);
  });

  it("override fixes the tier from the first frame and never probes", () => {
    const c = clock();
    const tc = createTierController({ override: "low", nowMs: c.now });
    expect(tc.tier).toBe("low");
    expect(tc.probing).toBe(false);
    tc.onRoundStart();
    expect(tc.onFrame(1)).toBe("low");
    c.advance(10_000);
    expect(tc.onFrame(1)).toBe("low");
    expect(tc.probing).toBe(false);
  });
});

describe("tier controller properties", () => {
  const tiers: QualityTier[] = ["high", "medium", "low"];
  const cost = fc.double({ min: 0, max: 60, noNaN: true });

  it("Feature: visual-pipeline-characters, Property 3: The tier is fixed from the probe end to the next round", () => {
    fc.assert(
      fc.property(
        fc.array(cost, { minLength: 0, maxLength: 600 }),
        fc.array(cost, { maxLength: 50 }),
        fc.option(fc.constantFrom(...tiers), { nil: null }),
        (probeCosts, laterCosts, override) => {
          const c = clock();
          const tc = createTierController({ override, nowMs: c.now });
          tc.onRoundStart();
          if (override !== null) {
            for (const x of [...probeCosts, ...laterCosts]) {
              if (tc.onFrame(x) !== override || tc.probing) return false;
            }
            return tc.tier === override && !tc.probing;
          }
          for (const x of probeCosts) {
            if (tc.onFrame(x) !== "high" || !tc.probing) return false;
          }
          c.advance(2000);
          const last = 1;
          const fixed = tc.onFrame(last);
          const expected = selectTier([...probeCosts, last].slice(0, PROBE_MAX_SAMPLES));
          if (fixed !== expected || tc.probing) return false;
          for (const x of laterCosts) {
            c.advance(500);
            if (tc.onFrame(x) !== fixed || tc.tier !== fixed || tc.probing) return false;
          }
          return true;
        },
      ),
      { numRuns: 100 },
    );
  });
});
