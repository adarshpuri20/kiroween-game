// Feature: monster-agents, Property 10: Intents follow fixed templates (Intent part)
// **Validates: Requirements 6.3, 6.4, 6.5, 6.6**
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { MAX_INTENT_LENGTH, renderIntent, shortenLabel } from "../../planner/intent";
import type { IntentKind } from "../../planner/monster-types";
import { propConfig } from "../support/prop-config";

const KINDS: readonly IntentKind[] = ["following", "cutting", "blocking", "wandering", "charging", "fleeing"];
const PREFIXES: Record<"following" | "cutting" | "blocking", string> = {
  following: "tracking scent to ",
  cutting: "cutting you off at ",
  blocking: "blocking the way at ",
};
const FIXED: Record<"wandering" | "charging" | "fleeing", string> = {
  wandering: "wandering the streets",
  charging: "charging at you",
  fleeing: "running away!",
};

const kindArb = fc.constantFrom(...KINDS);
const labelArb = fc.oneof(
  fc.string({ maxLength: 80 }),
  fc.constantFrom("5th Ave & Market St", "Market Street & Fifth Avenue", "Avenue Street Avenue Street Avenue Street"),
);

describe("Property 10: Intent templates", () => {
  it("is at most 40 characters for any kind and label", () => {
    fc.assert(
      fc.property(kindArb, fc.option(labelArb, { nil: undefined }), (kind, label) => {
        expect(renderIntent(kind, label).length).toBeLessThanOrEqual(MAX_INTENT_LENGTH);
      }),
      propConfig(),
    );
  });

  it("is equal for equal input", () => {
    fc.assert(
      fc.property(kindArb, fc.option(labelArb, { nil: undefined }), (kind, label) => {
        expect(renderIntent(kind, label)).toBe(renderIntent(kind, label));
      }),
      propConfig(),
    );
  });

  it("uses the template text for its kind", () => {
    fc.assert(
      fc.property(kindArb, fc.string({ minLength: 1, maxLength: 12 }).filter((s) => s.trim() !== ""), (kind, label) => {
        const text = renderIntent(kind, label);
        if (kind === "following" || kind === "cutting" || kind === "blocking") {
          expect(text).toBe(PREFIXES[kind] + label);
        } else {
          expect(text).toBe(FIXED[kind]);
        }
      }),
      propConfig(),
    );
  });

  it("uses 'the next junction' when there is no label", () => {
    for (const kind of ["following", "cutting", "blocking"] as const) {
      expect(renderIntent(kind)).toBe(PREFIXES[kind] + "the next junction");
      expect(renderIntent(kind).length).toBeLessThanOrEqual(MAX_INTENT_LENGTH);
      expect(renderIntent(kind, null)).toBe(renderIntent(kind, ""));
    }
  });

  it("wandering differs from charging", () => {
    fc.assert(
      fc.property(fc.option(labelArb, { nil: undefined }), (label) => {
        expect(renderIntent("wandering", label)).not.toBe(renderIntent("charging", label));
      }),
      propConfig(),
    );
  });
});

describe("shortenLabel", () => {
  it("leaves a fitting label alone, abbreviates, then truncates with an ellipsis", () => {
    expect(shortenLabel("Market St", 20)).toBe("Market St");
    expect(shortenLabel("Market Street", 9)).toBe("Market St");
    expect(shortenLabel("A very long street name indeed", 10)).toBe("A very lo\u2026");
    expect(shortenLabel("abc", 0)).toBe("");
  });
});
