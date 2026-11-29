import { describe, expect, it } from "vitest";
import fc from "fast-check";
import config, { resolveBase } from "../../game/vite.config";

describe("resolveBase", () => {
  it("returns / when VITE_BASE is unset", () => {
    expect(resolveBase({})).toBe("/");
  });

  it("returns / when VITE_BASE is blank", () => {
    expect(resolveBase({ VITE_BASE: "" })).toBe("/");
    expect(resolveBase({ VITE_BASE: "   " })).toBe("/");
  });

  it("returns the configured sub-path", () => {
    expect(resolveBase({ VITE_BASE: "/kiroween-game/" })).toBe("/kiroween-game/");
  });

  it("is the base used by the Vite config", () => {
    expect((config as { base?: string }).base).toBe(resolveBase(process.env));
  });

  // Property 1: Base resolution
  // **Validates: Requirements 2.1, 2.2**
  it("property: returns the trimmed value when non-empty, otherwise /, never empty", () => {
    fc.assert(
      fc.property(fc.option(fc.string(), { nil: undefined }), (value) => {
        const result = resolveBase({ VITE_BASE: value });
        const trimmed = value?.trim();
        expect(result).toBe(trimmed ? trimmed : "/");
        expect(result.length).toBeGreaterThan(0);
      }),
    );
  });
});
