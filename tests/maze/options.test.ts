import { describe, expect, it } from "vitest";
import { DEFAULT_OPTIONS, MAX_SEED, resolveOptions, validateSeed } from "../../maze/options";

describe("validateSeed", () => {
  it("accepts the edge values 0 and 4294967295 and a middle value", () => {
    expect(validateSeed(0)).toEqual({ ok: true, value: 0 });
    expect(validateSeed(4294967295)).toEqual({ ok: true, value: 4294967295 });
    expect(validateSeed(12345)).toEqual({ ok: true, value: 12345 });
    expect(MAX_SEED).toBe(4294967295);
  });

  const invalid: Array<[string, unknown]> = [
    ["negative", -1],
    ["fractional", 1.5],
    ["NaN", Number.NaN],
    ["Infinity", Number.POSITIVE_INFINITY],
    ["-Infinity", Number.NEGATIVE_INFINITY],
    ["too large", 4294967296],
    ["string", "5"],
    ["null", null],
    ["undefined", undefined],
    ["boolean", true],
    ["bigint", 5n],
    ["object", {}],
  ];

  it.each(invalid)("rejects %s", (_name, value) => {
    const r = validateSeed(value);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error.kind).toBe("invalid-seed");
      expect(r.error.received).toBe(value);
    }
  });
});

describe("resolveOptions", () => {
  it("returns the documented defaults", () => {
    expect(DEFAULT_OPTIONS).toEqual({
      deadEndThreshold: 40,
      mergeDistance: 8,
      treatSpacing: 12,
      minJunctions: 20,
      powerUpCount: 4,
    });
    expect(resolveOptions()).toEqual(DEFAULT_OPTIONS);
    expect(resolveOptions({})).toEqual(DEFAULT_OPTIONS);
  });

  it("overrides only the given values, including 0", () => {
    expect(resolveOptions({ deadEndThreshold: 0, powerUpCount: 2 })).toEqual({
      ...DEFAULT_OPTIONS,
      deadEndThreshold: 0,
      powerUpCount: 2,
    });
  });

  it("falls back to defaults for explicit undefined values", () => {
    expect(resolveOptions({ mergeDistance: undefined })).toEqual(DEFAULT_OPTIONS);
  });
});
