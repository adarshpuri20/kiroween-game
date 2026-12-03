import { describe, expect, it } from "vitest";
import { createKeyboard, type KeyTarget } from "../../../game/input/keyboard";
import type { Screen } from "../../../game/sim/state";

function fakeTarget() {
  const map = new Map<string, Set<(e: never) => void>>();
  const target: KeyTarget = {
    addEventListener: (t, l) => {
      if (!map.has(t)) map.set(t, new Set());
      map.get(t)!.add(l);
    },
    removeEventListener: (t, l) => {
      map.get(t)?.delete(l);
    },
  };
  const fire = (t: string, e: object = {}) => {
    for (const l of [...(map.get(t) ?? [])]) (l as (e: object) => void)(e);
  };
  const count = () => [...map.values()].reduce((n, s) => n + s.size, 0);
  return { target, fire, count };
}

function key(code: string, extra: object = {}) {
  const state = { prevented: false };
  return {
    state,
    ev: { code, repeat: false, preventDefault: () => (state.prevented = true), ...extra },
  };
}

describe("keyboard edge", () => {
  const setup = (screen: Screen = "playing") => {
    const f = fakeTarget();
    const kb = createKeyboard({ target: f.target, getScreen: () => screen });
    return { f, kb };
  };

  it("queues events in order and drains them", () => {
    const { f, kb } = setup();
    f.fire("keydown", key("ArrowLeft").ev);
    f.fire("keydown", key("KeyP").ev);
    f.fire("blur");
    expect(kb.drain()).toEqual([
      { type: "dir", dir: "left" },
      { type: "pause" },
      { type: "blur" },
    ]);
    expect(kb.drain()).toEqual([]);
  });

  it("prevents default only for arrows, Space and Esc", () => {
    const { f } = setup();
    for (const code of ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space", "Escape"]) {
      const k = key(code);
      f.fire("keydown", k.ev);
      expect(k.state.prevented, code).toBe(true);
    }
    for (const code of ["KeyW", "KeyP", "Enter", "Tab", "KeyA"]) {
      const k = key(code);
      f.fire("keydown", k.ev);
      expect(k.state.prevented, code).toBe(false);
    }
  });

  it("leaves Space to a focused button and arrows to a select", () => {
    const { f } = setup("gameOver");
    const space = key("Space", { target: { tagName: "BUTTON" } });
    f.fire("keydown", space.ev);
    expect(space.state.prevented).toBe(false);
    const arrow = key("ArrowDown", { target: { tagName: "SELECT" } });
    f.fire("keydown", arrow.ev);
    expect(arrow.state.prevented).toBe(false);
  });

  it("P and Esc still pause and resume while the Resume button has focus; Space and Enter on it do not map", () => {
    let screen: Screen = "playing";
    const f = fakeTarget();
    const kb = createKeyboard({ target: f.target, getScreen: () => screen });
    const button = { tagName: "BUTTON" };
    for (const code of ["KeyP", "Escape"]) {
      screen = "playing";
      f.fire("keydown", key(code, { target: button }).ev);
      screen = "paused";
      f.fire("keydown", key(code, { target: button }).ev);
      expect(kb.drain(), code).toEqual([{ type: "pause" }, { type: "pause" }]);
    }
    for (const code of ["Space", "Enter"]) {
      f.fire("keydown", key(code, { target: button }).ev);
    }
    expect(kb.drain()).toEqual([]);
  });

  it("ignores keys when the Game lacks focus", () => {
    const f = fakeTarget();
    const kb = createKeyboard({ target: f.target, getScreen: () => "playing", hasFocus: () => false });
    const k = key("ArrowUp");
    f.fire("keydown", k.ev);
    expect(k.state.prevented).toBe(false);
    expect(kb.drain()).toEqual([]);
  });

  it("dispose removes listeners", () => {
    const { f, kb } = setup();
    expect(f.count()).toBe(2);
    kb.dispose();
    expect(f.count()).toBe(0);
    f.fire("keydown", key("ArrowUp").ev);
    f.fire("blur");
    expect(kb.drain()).toEqual([]);
  });
});
