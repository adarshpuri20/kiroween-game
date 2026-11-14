import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { DEFAULT_OVERPASS_ENDPOINT, resolveEndpoint } from "../../maze/scripts/env";

// Feature: dev-env, Property 1: Endpoint resolution order
// **Validates: Requirements 5.3, 5.4**
describe("Feature: dev-env, Property 1: Endpoint resolution order", () => {
  const optStr = fc.option(fc.oneof(fc.constant(""), fc.string()), { nil: undefined });
  const envArb = fc.record(
    { OVERPASS_ENDPOINT: optStr, OTHER: fc.string() },
    { requiredKeys: ["OTHER"] },
  );

  it("returns flag, else non-empty OVERPASS_ENDPOINT, else default", () => {
    fc.assert(
      fc.property(optStr, envArb, (flag, env) => {
        const fromEnv = env.OVERPASS_ENDPOINT;
        const expected =
          flag !== undefined && flag !== ""
            ? flag
            : fromEnv !== undefined && fromEnv !== ""
              ? fromEnv
              : DEFAULT_OVERPASS_ENDPOINT;
        expect(resolveEndpoint(flag, env)).toBe(expected);
      }),
      { numRuns: 200 },
    );
  });
});
