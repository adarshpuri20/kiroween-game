// Phone touch controls: a swipe makes the same `dir` event as an arrow key, only while the round steers.
import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { createTouch, SWIPE_MIN_PX, swipeDir, type PointerLike } from "../../../game/input/touch";
import { mapKey } from "../../../game/input/key-map";
import type { Screen } from "../../../game/sim/state";

function fakeTarget() {
  const listeners = new Map<string, (e: PointerLike) => void>();
  return {
    addEventListener: (type: string, fn: (e: never) => void) => { listeners.set(type, fn as (e: PointerLike) => void); },
    removeEventListener: (type: string) => { listeners.delete(type); },
    fire(type: string, x: number, y: number, id = 1, pointerType = "touch") {
      let prevented = false;
      listeners.get(type)?.({ pointerId: id, pointerType, clientX: x, clientY: y, preventDefault: () => { prevented = true; } });
      return prevented;
    },
    count: () => listeners.size,
  };
}

describe("swipeDir", () => {
  it("ignores short movements and picks the longer axis; screen up is up", () => {
    expect(swipeDir(SWIPE_MIN_PX - 1, 0)).toBeNull();
    expect(swipeDir(30, 5)).toBe("right");
    expect(swipeDir(-30, 5)).toBe("left");
    expect(swipeDir(5, -30)).toBe("up");
    expect(swipeDir(5, 30)).toBe("down");
  });

  it("property: any swipe at least the threshold long gives the arrow key for its dominant direction", () => {
    fc.assert(fc.property(fc.integer({ min: -400, max: 400 }), fc.integer({ min: -400, max: 400 }), (dx, dy) => {
      const d = swipeDir(dx, dy);
      if (Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE_MIN_PX) return d === null;
      const key = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "ArrowRight" : "ArrowLeft") : (dy > 0 ? "ArrowDown" : "ArrowUp");
      const ev = mapKey(key, "playing", false);
      return ev !== null && ev.type === "dir" && ev.dir === d;
    }));
  });
});

describe("createTouch", () => {
  const setup = (screen: Screen = "playing") => {
    const target = fakeTarget();
    let s = screen;
    const touch = createTouch({ target, getScreen: () => s });
    return { target, touch, setScreen: (n: Screen) => { s = n; } };
  };

  it("one drag can steer round two corners without lifting the finger", () => {
    const { target, touch } = setup();
    target.fire("pointerdown", 100, 100);
    expect(target.fire("pointermove", 140, 102)).toBe(true);
    target.fire("pointermove", 170, 104); // still right: no repeat event
    target.fire("pointermove", 172, 60);
    target.fire("pointerup", 172, 60);
    expect(touch.drain()).toEqual([{ type: "dir", dir: "right" }, { type: "dir", dir: "up" }]);
    expect(touch.drain()).toEqual([]);
  });

  it("does not steer on menus, while paused or on game over, and leaves page gestures alone there", () => {
    for (const screen of ["paused", "gameOver", "stageCleared"] as Screen[]) {
      const { target, touch } = setup(screen);
      target.fire("pointerdown", 0, 0);
      expect(target.fire("pointermove", 80, 0)).toBe(false);
      expect(touch.drain()).toEqual([]);
    }
  });

  it("steers during the countdown, like the arrow keys", () => {
    const { target, touch } = setup("countdown");
    target.fire("pointerdown", 0, 0);
    target.fire("pointermove", 0, 50);
    expect(touch.drain()).toEqual([{ type: "dir", dir: "down" }]);
  });

  it("ignores the mouse and a second finger", () => {
    const { target, touch } = setup();
    target.fire("pointerdown", 0, 0, 1, "mouse");
    target.fire("pointermove", 80, 0, 1, "mouse");
    target.fire("pointerdown", 0, 0, 2);
    target.fire("pointerdown", 0, 0, 3);
    target.fire("pointermove", 0, 80, 3);
    expect(touch.drain()).toEqual([]);
    target.fire("pointermove", -80, 0, 2);
    expect(touch.drain()).toEqual([{ type: "dir", dir: "left" }]);
  });

  it("dispose removes every listener", () => {
    const { target, touch } = setup();
    expect(target.count()).toBe(4);
    touch.dispose();
    expect(target.count()).toBe(0);
  });
});
