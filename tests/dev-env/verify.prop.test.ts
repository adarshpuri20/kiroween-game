import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { runSteps, type Step } from "../../scripts/verify";

// Feature: dev-env, Property 2: Verify stops at the first failure
describe("Feature: dev-env, Property 2: Verify stops at the first failure", () => {
  it("returns the first non-zero code and runs no later step", () => {
    // **Validates: Requirements 6.1**
    const cases = fc
      .array(
        fc.record({
          name: fc.string({ minLength: 1, maxLength: 8 }),
          args: fc.array(fc.string({ maxLength: 8 }), { maxLength: 3 }),
          code: fc.oneof(fc.constant(0), fc.integer({ min: -255, max: 255 })),
        }),
        { maxLength: 12 },
      )
      .map((items) => items.map((item, index) => ({ ...item, name: `${index}:${item.name}` })));

    fc.assert(
      fc.property(cases, (items) => {
        const steps: Step[] = items.map(({ name, args }) => ({ name, args }));
        const codes = new Map(items.map((item) => [item.name, item.code]));
        const ran: string[] = [];
        const result = runSteps(steps, (step) => {
          ran.push(step.name);
          return codes.get(step.name) ?? 0;
        });

        const firstFailure = items.findIndex((item) => item.code !== 0);
        if (firstFailure === -1) {
          expect(result).toBe(0);
          expect(ran).toEqual(items.map((item) => item.name));
        } else {
          expect(result).toBe(items[firstFailure]?.code);
          expect(ran).toEqual(items.slice(0, firstFailure + 1).map((item) => item.name));
        }
      }),
      { numRuns: 100 },
    );
  });
});
