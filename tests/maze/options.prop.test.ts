import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { validateSeed, MAX_SEED } from "../../maze/options";
import { PROP_CONFIG } from "./support/prop-config";

// Feature: maze-core, Property 10: Seed validation
// **Validates: Requirements 11.8**
describe("Property 10: Seed validation (validateSeed)", () => {
  it("accepts every integer in 0..4294967295", () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: MAX_SEED }), (seed) => {
        const r = validateSeed(seed);
        expect(r).toEqual({ ok: true, value: seed });
      }),
      PROP_CONFIG,
    );
  });

  it("accepts the range boundaries", () => {
    expect(validateSeed(0).ok).toBe(true);
    expect(validateSeed(MAX_SEED).ok).toBe(true);
  });

  const invalidNumbers = fc.oneof(
    fc.integer({ min: -4294967296, max: -1 }),
    fc.integer({ min: MAX_SEED + 1, max: Number.MAX_SAFE_INTEGER }),
    fc.double({ noNaN: true }).filter((n) => !Number.isInteger(n)),
    fc.constantFrom(NaN, Infinity, -Infinity, -0.5, 0.5, MAX_SEED + 0.5, 1e300, -1e300),
  );

  const nonNumbers = fc.oneof(
    fc.string(),
    fc.boolean(),
    fc.constant(null),
    fc.constant(undefined),
    fc.bigInt(),
    fc.array(fc.integer()),
    fc.object(),
    fc.integer({ min: 0, max: 1000 }).map((n) => String(n)),
  );

  it("rejects out-of-range, fractional, non-finite numbers with invalid-seed", () => {
    fc.assert(
      fc.property(invalidNumbers, (seed) => {
        const r = validateSeed(seed);
        expect(r.ok).toBe(false);
        if (!r.ok) {
          expect(r.error.kind).toBe("invalid-seed");
          expect(Object.is(r.error.received, seed)).toBe(true);
        }
      }),
      PROP_CONFIG,
    );
  });

  it("rejects non-number values with invalid-seed", () => {
    fc.assert(
      fc.property(nonNumbers, (seed) => {
        const r = validateSeed(seed);
        expect(r.ok).toBe(false);
        if (!r.ok) {
          expect(r.error.kind).toBe("invalid-seed");
          expect(r.error.received).toBe(seed);
        }
      }),
      PROP_CONFIG,
    );
  });
});
