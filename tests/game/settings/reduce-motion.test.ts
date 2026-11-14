import { describe, expect, it } from "vitest";
import { createReduceMotion, REDUCE_MOTION_KEY } from "../../../game/settings/reduce-motion";
import { createFakeStorage } from "../../support/fake-storage";

function make(fake: ReturnType<typeof createFakeStorage>, prefers: boolean) {
  return createReduceMotion({ getStorage: () => fake.access(), prefersReduced: () => prefers });
}

describe("createReduceMotion", () => {
  it("defaults to the media query when nothing is saved", () => {
    expect(make(createFakeStorage(), true).get()).toBe(true);
    expect(make(createFakeStorage(), false).get()).toBe(false);
  });

  it("a saved value wins over the media query", () => {
    const fake = createFakeStorage(new Map([[REDUCE_MOTION_KEY, "false"]]));
    expect(make(fake, true).get()).toBe(false);
    const fake2 = createFakeStorage(new Map([[REDUCE_MOTION_KEY, "true"]]));
    expect(make(fake2, false).get()).toBe(true);
  });

  it("ignores invalid saved text", () => {
    const fake = createFakeStorage(new Map([[REDUCE_MOTION_KEY, "yes"]]));
    expect(make(fake, true).get()).toBe(true);
    expect(make(fake, false).get()).toBe(false);
  });

  it("set persists and notifies subscribers until unsubscribed", () => {
    const fake = createFakeStorage();
    const setting = make(fake, false);
    const seen: boolean[] = [];
    const off = setting.subscribe((v) => seen.push(v));
    setting.set(true);
    off();
    setting.set(false);
    expect(seen).toEqual([true]);
    expect(fake.data.get(REDUCE_MOTION_KEY)).toBe("false");
  });

  it("keeps the in-memory value when storage throws", () => {
    const fake = createFakeStorage();
    fake.failGet = true;
    fake.failSet = true;
    const setting = make(fake, true);
    expect(setting.get()).toBe(true);
    expect(() => setting.set(false)).not.toThrow();
    expect(setting.get()).toBe(false);
  });

  it("keeps the in-memory value when storage access throws", () => {
    const fake = createFakeStorage();
    fake.failAccess = true;
    const setting = make(fake, false);
    expect(() => setting.set(true)).not.toThrow();
    expect(setting.get()).toBe(true);
  });
});
