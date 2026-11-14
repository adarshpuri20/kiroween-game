import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { parseQualityOverride } from "../../../game/render3d/quality/quality-override";
import {
  MIN_PROBE_FRAMES,
  TIER_HIGH_MAX_MS,
  TIER_MEDIUM_MAX_MS,
  percentile95,
  selectTier,
} from "../../../game/render3d/quality/tier-selector";

const fill = (n: number, v: number): number[] => Array.from({ length: n }, () => v);

describe("selectTier", () => {
  it("exposes the design constants", () => {
    expect([TIER_HIGH_MAX_MS, TIER_MEDIUM_MAX_MS, MIN_PROBE_FRAMES]).toEqual([14, 22, 10]);
  });
  it("uses thresholds at 14 and 22 ms inclusively", () => {
    expect(selectTier(fill(20, 14))).toBe("high");
    expect(selectTier(fill(20, 14.01))).toBe("medium");
    expect(selectTier(fill(20, 22))).toBe("medium");
    expect(selectTier(fill(20, 22.01))).toBe("low");
  });
  it("returns medium for an empty list and for 9 samples", () => {
    expect(selectTier([])).toBe("medium");
    expect(selectTier(fill(9, 1))).toBe("medium");
    expect(selectTier(fill(9, 100))).toBe("medium");
  });
  it("decides on 10 samples", () => {
    expect(selectTier(fill(10, 1))).toBe("high");
    expect(selectTier(fill(10, 100))).toBe("low");
  });
  it("percentile95 uses nearest rank", () => {
    const s = Array.from({ length: 20 }, (_, i) => i + 1);
    expect(percentile95(s)).toBe(19);
    expect(percentile95([])).toBe(0);
  });
  it("does not modify the input", () => {
    const input = [30, 1, 20, 5, 9, 2, 3, 4, 8, 7];
    const copy = [...input];
    selectTier(input);
    expect(input).toEqual(copy);
  });
});

describe("parseQualityOverride", () => {
  it("parses accepted values", () => {
    expect(parseQualityOverride("?quality=high")).toBe("high");
    expect(parseQualityOverride("?a=1&quality=low")).toBe("low");
    expect(parseQualityOverride("quality=medium")).toBe("medium");
  });
  it("rejects unknown, empty and missing values", () => {
    expect(parseQualityOverride("?quality=ultra")).toBeNull();
    expect(parseQualityOverride("?quality=")).toBeNull();
    expect(parseQualityOverride("")).toBeNull();
    expect(parseQualityOverride("?a=1")).toBeNull();
  });
  it("last quality parameter wins", () => {
    expect(parseQualityOverride("?quality=high&quality=low")).toBe("low");
    expect(parseQualityOverride("?quality=high&quality=ultra")).toBeNull();
  });
});

const cost = fc.double({ min: 0, max: 100, noNaN: true });

describe("tier selector properties", () => {
  it("Feature: visual-pipeline-characters, Property 1: Tier selection follows the 95th percentile", () => {
    fc.assert(
      fc.property(fc.array(cost, { maxLength: 60 }), (costs) => {
        const tier = selectTier(costs);
        if (costs.length < 10) return tier === "medium";
        const sorted = [...costs].sort((a, b) => a - b);
        const p95 = sorted[Math.ceil(0.95 * sorted.length) - 1]!;
        const expected = p95 <= 14 ? "high" : p95 <= 22 ? "medium" : "low";
        return tier === expected;
      }),
      { numRuns: 200 },
    );
  });

  it("Feature: visual-pipeline-characters, Property 2: Tier selection is pure and order-independent", () => {
    fc.assert(
      fc.property(
        fc.array(cost, { maxLength: 60 }).chain((a) => fc.tuple(fc.constant(a), fc.shuffledSubarray(a, { minLength: a.length, maxLength: a.length }))),
        ([costs, shuffled]) => {
          const before = [...costs];
          const first = selectTier(costs);
          const second = selectTier(costs);
          return (
            first === second &&
            selectTier(shuffled) === first &&
            costs.every((v, i) => v === before[i])
          );
        },
      ),
      { numRuns: 200 },
    );
  });

  it("Feature: visual-pipeline-characters, Property 4: Quality override parsing", () => {
    const value = fc.oneof(
      fc.constantFrom("high", "medium", "low", "", "ultra", "HIGH", "High"),
      fc.stringMatching(/^[a-z0-9]{0,8}$/),
    );
    const key = fc.constantFrom("quality", "a", "q", "Quality", "quality2");
    const pairs = fc.array(fc.tuple(key, value), { maxLength: 8 });
    fc.assert(
      fc.property(pairs, fc.boolean(), (list, withQuestion) => {
        const search = (withQuestion ? "?" : "") + list.map(([k, v]) => `${k}=${v}`).join("&");
        const qs = list.filter(([k]) => k === "quality");
        const last = qs.length > 0 ? qs[qs.length - 1]![1] : null;
        const expected = last === "high" || last === "medium" || last === "low" ? last : null;
        const others = list.filter(([k]) => k !== "quality");
        const onlyOthers = (withQuestion ? "?" : "") + others.map(([k, v]) => `${k}=${v}`).join("&");
        return parseQualityOverride(search) === expected && parseQualityOverride(onlyOthers) === null;
      }),
      { numRuns: 200 },
    );
  });
});
