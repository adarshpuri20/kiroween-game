// "Show turn hints" setting (play-feel 4.6).
// **Validates: Requirements 4.6**
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { bindTurnHints, createTurnHints, TURN_HINTS_KEY } from "../../../game/settings/turn-hints";
import type { DocumentLike, ElementLike } from "../../../game/ui/shell";
import { createFakeStorage } from "../../support/fake-storage";

const make = (fake: ReturnType<typeof createFakeStorage>) => createTurnHints({ getStorage: () => fake.access() });

describe("turn hints setting", () => {
  it("is on by default and reads a saved off", () => {
    expect(make(createFakeStorage()).get()).toBe(true);
    expect(make(createFakeStorage(new Map([[TURN_HINTS_KEY, "off"]]))).get()).toBe(false);
    expect(make(createFakeStorage(new Map([[TURN_HINTS_KEY, "on"]]))).get()).toBe(true);
  });

  it("saves a change and keeps the session value when storage throws", () => {
    const fake = createFakeStorage();
    const s = make(fake);
    s.set(false);
    expect(fake.data.get(TURN_HINTS_KEY)).toBe("off");
    const broken = createFakeStorage();
    broken.failGet = true;
    broken.failSet = true;
    const b = make(broken);
    expect(b.get()).toBe(true);
    expect(() => b.set(false)).not.toThrow();
    expect(b.get()).toBe(false);
  });

  it("binds the start-panel checkbox", () => {
    let onChange: () => void = () => {};
    const el = { checked: false, addEventListener: (_t: string, l: () => void) => void (onChange = l) } as unknown as ElementLike;
    const doc = { getElementById: (id: string) => (id === "turn-hints" ? el : null) } as unknown as DocumentLike;
    const s = make(createFakeStorage());
    bindTurnHints(doc, s);
    expect(el.checked).toBe(true);
    el.checked = false;
    onChange();
    expect(s.get()).toBe(false);
  });

  it("the start panel has the checkbox, ticked", () => {
    const html = readFileSync("game/index.html", "utf8");
    expect(html).toContain('<label for="turn-hints"><input type="checkbox" id="turn-hints" checked /> Show turn hints</label>');
  });
});
