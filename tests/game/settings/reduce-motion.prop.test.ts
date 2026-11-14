import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { createReduceMotion, REDUCE_MOTION_KEY } from "../../../game/settings/reduce-motion";
import { createFakeStorage } from "../../support/fake-storage";
import { propConfig } from "../../support/prop-config";

// Feature: render-3d, Property 16: Reduce_Motion setting round trip
// **Validates: Requirements 12.2, 12.3, 12.4, 12.5, 12.6, 12.8**

const savedArb = fc.oneof(fc.constant(null), fc.constantFrom("true", "false"), fc.string({ maxLength: 8 }));

describe("Property 16: Reduce_Motion setting round trip", () => {
  it("a fresh setting reads the valid saved boolean, otherwise the media query", () => {
    fc.assert(
      fc.property(fc.boolean(), savedArb, (prefers, saved) => {
        const data = new Map<string, string>();
        if (saved !== null) data.set(REDUCE_MOTION_KEY, saved);
        const fake = createFakeStorage(data);
        const setting = createReduceMotion({ getStorage: () => fake.access(), prefersReduced: () => prefers });
        const expected = saved === "true" ? true : saved === "false" ? false : prefers;
        expect(setting.get()).toBe(expected);
      }),
      propConfig("reduce motion initial"),
    );
  });

  it("set(v) then a new setting over the same storage reads v", () => {
    fc.assert(
      fc.property(fc.boolean(), fc.boolean(), (prefers, v) => {
        const fake = createFakeStorage();
        const first = createReduceMotion({ getStorage: () => fake.access(), prefersReduced: () => prefers });
        first.set(v);
        expect(first.get()).toBe(v);
        const second = createReduceMotion({ getStorage: () => createFakeStorage(fake.data).access(), prefersReduced: () => prefers });
        expect(second.get()).toBe(v);
      }),
      propConfig("reduce motion round trip"),
    );
  });

  it("with throwing storage, get after set(v) returns v and nothing is raised", () => {
    fc.assert(
      fc.property(fc.boolean(), fc.boolean(), fc.boolean(), fc.boolean(), (prefers, v, failGet, failAccess) => {
        const fake = createFakeStorage();
        fake.failGet = failGet;
        fake.failSet = true;
        fake.failAccess = failAccess;
        const setting = createReduceMotion({ getStorage: () => fake.access(), prefersReduced: () => prefers });
        expect(() => setting.set(v)).not.toThrow();
        expect(setting.get()).toBe(v);
      }),
      propConfig("reduce motion throwing storage"),
    );
  });
});
