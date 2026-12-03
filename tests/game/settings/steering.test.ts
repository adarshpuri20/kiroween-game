import { describe, expect, it } from "vitest";
import { bindSteering, createSteering, STEERING_KEY } from "../../../game/settings/steering";
import type { DocumentLike, ElementLike } from "../../../game/ui/shell";
import { createFakeStorage } from "../../support/fake-storage";

function make(fake: ReturnType<typeof createFakeStorage>) {
  return createSteering({ getStorage: () => fake.access() });
}

function fakeCheckbox() {
  let onChange: () => void = () => {};
  const el = {
    hidden: false,
    textContent: null,
    checked: false,
    focus() {},
    setAttribute() {},
    appendChild() {},
    addEventListener(_t: string, l: () => void) {
      onChange = l;
    },
  } as unknown as ElementLike;
  const doc = {
    getElementById: (id: string) => (id === "steering-woody" ? el : null),
    createElement: () => el,
  } as DocumentLike;
  return { el, doc, fire: () => onChange() };
}

describe("createSteering", () => {
  it("defaults to woody when nothing is saved", () => {
    expect(make(createFakeStorage()).get()).toBe("woody");
  });

  it("reads a saved value, and ignores invalid text", () => {
    expect(make(createFakeStorage(new Map([[STEERING_KEY, "screen"]]))).get()).toBe("screen");
    expect(make(createFakeStorage(new Map([[STEERING_KEY, "woody"]]))).get()).toBe("woody");
    expect(make(createFakeStorage(new Map([[STEERING_KEY, "left"]]))).get()).toBe("woody");
  });

  it("set persists and notifies subscribers until unsubscribed", () => {
    const fake = createFakeStorage();
    const setting = make(fake);
    const seen: string[] = [];
    const off = setting.subscribe((v) => seen.push(v));
    setting.set("screen");
    off();
    setting.set("woody");
    expect(seen).toEqual(["screen"]);
    expect(fake.data.get(STEERING_KEY)).toBe("woody");
  });

  it("uses woody and keeps the session value when storage throws", () => {
    const fake = createFakeStorage();
    fake.failGet = true;
    fake.failSet = true;
    const setting = make(fake);
    expect(setting.get()).toBe("woody");
    expect(() => setting.set("screen")).not.toThrow();
    expect(setting.get()).toBe("screen");
  });

  it("uses woody and keeps the session value when storage access throws", () => {
    const fake = createFakeStorage();
    fake.failAccess = true;
    const setting = make(fake);
    expect(setting.get()).toBe("woody");
    expect(() => setting.set("screen")).not.toThrow();
    expect(setting.get()).toBe("screen");
  });
});

describe("bindSteering", () => {
  it("shows the saved choice and saves a change", () => {
    const fake = createFakeStorage(new Map([[STEERING_KEY, "screen"]]));
    const setting = make(fake);
    const { el, doc, fire } = fakeCheckbox();
    bindSteering(doc, setting);
    expect(el.checked).toBe(false);
    el.checked = true;
    fire();
    expect(setting.get()).toBe("woody");
    expect(fake.data.get(STEERING_KEY)).toBe("woody");
  });

  it("follows later changes of the setting", () => {
    const setting = make(createFakeStorage());
    const { el, doc } = fakeCheckbox();
    bindSteering(doc, setting);
    expect(el.checked).toBe(true);
    setting.set("screen");
    expect(el.checked).toBe(false);
  });

  it("does nothing when the checkbox is missing", () => {
    const setting = make(createFakeStorage());
    const doc = { getElementById: () => null, createElement: () => null } as unknown as DocumentLike;
    expect(() => bindSteering(doc, setting)()).not.toThrow();
  });
});
