// monster-agents, Property 15: The chosen plan always equals the local plan
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { chooseSource } from "../../../game/agents/beat-plans";
import type { IntentKind, MonsterPlan } from "../../../planner/monster-types";
import { monsterPlansEqual } from "../../../planner/plan-equal";
import type { Traversal } from "../../../planner/types";
import { propConfig } from "../../support/prop-config";

const stepArb: fc.Arbitrary<Traversal> = fc.record({
  corridorId: fc.constantFrom("A", "B", "C"),
  fromDistance: fc.integer({ min: 0, max: 100 }),
  toDistance: fc.integer({ min: 0, max: 100 }),
  fromJunction: fc.option(fc.integer({ min: 1, max: 5 }), { nil: null }),
  toJunction: fc.option(fc.integer({ min: 1, max: 5 }), { nil: null }),
});

const planArb: fc.Arbitrary<MonsterPlan> = fc.record({
  plan: fc.array(stepArb, { maxLength: 4 }).map((steps) => ({ steps, length: steps.length })),
  destination: fc.oneof(
    fc.integer({ min: 1, max: 5 }).map((junctionId) => ({ kind: "junction" as const, junctionId })),
    fc.record({
      kind: fc.constant("corridor" as const),
      corridorId: fc.constantFrom("A", "B"),
      distance: fc.integer({ min: 0, max: 100 }),
    }),
  ),
  mode: fc.constantFrom<"normal" | "frightened">("normal", "frightened"),
  charging: fc.boolean(),
  intentKind: fc.constantFrom<IntentKind>("following", "cutting", "blocking", "wandering", "charging", "fleeing"),
  intent: fc.string({ maxLength: 40 }),
});

// The server result is absent, a copy of the local plan, or an independent plan; any arrival time.
const caseArb = fc.record({
  local: planArb,
  other: planArb,
  kind: fc.constantFrom("absent", "copy", "other"),
  arrivedMs: fc.integer({ min: 0, max: 400 }),
  deadlineMs: fc.integer({ min: 0, max: 400 }),
});

describe("Property 15: The chosen plan always equals the local plan", () => {
  it("returns the server plan only when in time and equal, and flags only in-time differences", () => {
    fc.assert(
      fc.property(caseArb, (c) => {
        const serverPlan = c.kind === "copy" ? structuredClone(c.local) : c.other;
        const server = c.kind === "absent" ? null : { plan: serverPlan, arrivedMs: c.arrivedMs };
        const r = chooseSource(c.local, server, c.deadlineMs);
        const inTime = server !== null && c.arrivedMs <= c.deadlineMs;
        const equal = server !== null && monsterPlansEqual(c.local, server.plan);

        expect(monsterPlansEqual(r.plan, c.local)).toBe(true);
        expect(r.source === "server").toBe(inTime && equal);
        expect(r.mismatch).toBe(inTime && !equal);
        if (r.source === "local") expect(r.plan).toBe(c.local);
      }),
      propConfig("Property 15: The chosen plan always equals the local plan"),
    );
  });
});
