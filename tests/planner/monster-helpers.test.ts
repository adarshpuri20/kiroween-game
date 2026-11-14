// Unit tests for planner prng, monsterPlansEqual and labelFor.
import { describe, expect, it } from "vitest";
import { labelFor, NO_LABEL } from "../../planner/labels";
import type { MonsterPlan } from "../../planner/monster-types";
import { monsterPlansEqual } from "../../planner/plan-equal";
import { hashSeed, mulberry32, nameCode } from "../../planner/prng";

function samplePlan(): MonsterPlan {
  return {
    plan: {
      steps: [{ corridorId: "c1", fromDistance: 0, toDistance: 10, fromJunction: 1, toJunction: 2 }],
      length: 10,
    },
    destination: { kind: "junction", junctionId: 2 },
    mode: "normal",
    charging: false,
    intentKind: "cutting",
    intent: "cutting you off at the next junction",
  };
}

describe("prng", () => {
  it("mulberry32 is deterministic and in [0, 1)", () => {
    const a = mulberry32(42);
    const b = mulberry32(42);
    for (let i = 0; i < 20; i++) {
      const v = a();
      expect(v).toBe(b());
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
    expect(mulberry32(1)()).not.toBe(mulberry32(2)());
  });

  it("hashSeed is stable, order-sensitive and unsigned 32-bit", () => {
    expect(hashSeed(1, 2, 3)).toBe(hashSeed(1, 2, 3));
    expect(hashSeed(1, 2, 3)).not.toBe(hashSeed(3, 2, 1));
    expect(hashSeed(1, 2)).not.toBe(hashSeed(1, 3));
    const h = hashSeed(-5, 2 ** 40, 7);
    expect(Number.isInteger(h) && h >= 0 && h < 2 ** 32).toBe(true);
  });

  it("nameCode is stable and differs per monster", () => {
    expect(nameCode("franky")).toBe(nameCode("franky"));
    const codes = new Set(["wolfy", "drac", "mummie", "franky"].map(nameCode));
    expect(codes.size).toBe(4);
  });
});

describe("monsterPlansEqual", () => {
  it("is true for equal copies and false when any field differs", () => {
    const a = samplePlan();
    expect(monsterPlansEqual(a, samplePlan())).toBe(true);
    const variants: MonsterPlan[] = [
      { ...samplePlan(), intent: "x" },
      { ...samplePlan(), intentKind: "blocking" },
      { ...samplePlan(), charging: true },
      { ...samplePlan(), mode: "frightened" },
      { ...samplePlan(), destination: { kind: "junction", junctionId: 3 } },
      { ...samplePlan(), destination: { kind: "corridor", corridorId: "c1", distance: 2 } },
      { ...samplePlan(), plan: { ...samplePlan().plan, length: 11 } },
      { ...samplePlan(), plan: { steps: [], length: 10 } },
      {
        ...samplePlan(),
        plan: { length: 10, steps: [{ ...samplePlan().plan.steps[0]!, toDistance: 9 }] },
      },
    ];
    for (const v of variants) expect(monsterPlansEqual(a, v)).toBe(false);
  });
});

describe("labelFor", () => {
  const labels = new Map([
    [1, "5th Ave & Market St"],
    [2, ""],
  ]);
  it("returns the label, or the fallback when missing, empty or no lookup", () => {
    expect(labelFor(labels, 1)).toBe("5th Ave & Market St");
    expect(labelFor(labels, 3)).toBe(NO_LABEL);
    expect(labelFor(labels, 2)).toBe(NO_LABEL);
    expect(labelFor(undefined, 1)).toBe("the next junction");
    expect(labelFor(labels, null)).toBe(NO_LABEL);
  });
});
