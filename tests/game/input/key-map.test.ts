import { describe, expect, it } from "vitest";
import { mapKey } from "../../../game/input/key-map";
import type { Screen } from "../../../game/sim/state";

const SCREENS: Screen[] = ["countdown", "playing", "paused", "stageCleared", "gameOver"];

describe("mapKey", () => {
  const dirKeys: [string, string][] = [
    ["ArrowUp", "up"],
    ["ArrowDown", "down"],
    ["ArrowLeft", "left"],
    ["ArrowRight", "right"],
    ["KeyW", "up"],
    ["KeyS", "down"],
    ["KeyA", "left"],
    ["KeyD", "right"],
  ];

  it.each(dirKeys)("%s maps to dir %s in countdown and playing", (code, dir) => {
    for (const screen of ["countdown", "playing"] as Screen[]) {
      expect(mapKey(code, screen, false)).toEqual({ type: "dir", dir });
    }
  });

  it("gives no direction on paused or gameOver", () => {
    for (const screen of ["paused", "gameOver"] as Screen[]) {
      expect(mapKey("ArrowUp", screen, false)).toBeNull();
    }
  });

  it("drops repeated keys", () => {
    expect(mapKey("ArrowUp", "playing", true)).toBeNull();
    expect(mapKey("KeyP", "playing", true)).toBeNull();
  });

  it("maps P and Escape to pause only in playing and paused", () => {
    for (const code of ["KeyP", "Escape"]) {
      for (const screen of SCREENS) {
        const expected = screen === "playing" || screen === "paused" ? { type: "pause" } : null;
        expect(mapKey(code, screen, false)).toEqual(expected);
      }
    }
  });

  it("ignores every key on stageCleared", () => {
    for (const [code] of dirKeys) expect(mapKey(code, "stageCleared", false)).toBeNull();
    expect(mapKey("KeyP", "stageCleared", false)).toBeNull();
    expect(mapKey("Escape", "stageCleared", false)).toBeNull();
  });

  it("ignores unknown keys, Enter and Space", () => {
    for (const code of ["KeyZ", "Enter", "Space", ""]) {
      for (const screen of SCREENS) expect(mapKey(code, screen, false)).toBeNull();
    }
  });
});
