/** Requirements 1.1, 1.2, 1.3, 2.1, 2.2, 2.3. */
import { describe, expect, it } from "vitest";
import { bufferRatio, passList, tierConfig } from "../../../../game/render3d/quality/pass-list";

describe("passList", () => {
  it("high is render, gtao, bloom, output", () => {
    expect(passList("high")).toEqual(["render", "gtao", "bloom", "output"]);
  });

  it("medium is render, bloom, output", () => {
    expect(passList("medium")).toEqual(["render", "bloom", "output"]);
  });

  it("low is empty", () => {
    expect(passList("low")).toEqual([]);
  });

  it("has no SMAA pass in any tier and output comes last after bloom", () => {
    for (const tier of ["high", "medium"] as const) {
      const list = passList(tier) as readonly string[];
      expect(list).not.toContain("smaa");
      expect(list[list.length - 1]).toBe("output");
      expect(list.indexOf("output")).toBeGreaterThan(list.indexOf("bloom"));
    }
  });

  it("GTAO appears only in high", () => {
    expect(passList("high")).toContain("gtao");
    expect(passList("medium")).not.toContain("gtao");
    expect(passList("low")).not.toContain("gtao");
  });
});

describe("tierConfig", () => {
  it("high uses the composer with full-resolution bloom", () => {
    expect(tierConfig("high")).toEqual({ bloomScale: 1, usesComposer: true, msaa: true });
  });

  it("medium uses half-resolution bloom", () => {
    expect(tierConfig("medium")).toEqual({ bloomScale: 0.5, usesComposer: true, msaa: true });
  });

  it("low has no composer and uses hardware MSAA", () => {
    const c = tierConfig("low");
    expect(c.usesComposer).toBe(false);
    expect(c.msaa).toBe(true);
  });
});

describe("bufferRatio", () => {
  it("caps at 2", () => {
    expect(bufferRatio(2)).toBe(2);
    expect(bufferRatio(3)).toBe(2);
    expect(bufferRatio(100)).toBe(2);
  });

  it("passes through ratios from 1 to 2", () => {
    expect(bufferRatio(1)).toBe(1);
    expect(bufferRatio(1.5)).toBe(1.5);
  });

  it("returns 1 for NaN, 0, negative and infinite input", () => {
    expect(bufferRatio(Number.NaN)).toBe(1);
    expect(bufferRatio(0)).toBe(1);
    expect(bufferRatio(-1)).toBe(1);
    expect(bufferRatio(Number.POSITIVE_INFINITY)).toBe(1);
  });
});
