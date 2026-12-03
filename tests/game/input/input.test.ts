import { describe, expect, it } from "vitest";
import { createPlayerInput } from "../../../game/input/input";

const target = { addEventListener: () => undefined, removeEventListener: () => undefined };

describe("PlayerInput.push", () => {
  it("delivers pushed events at the next drain, once, in order", () => {
    const input = createPlayerInput({ keyTarget: target, getScreen: () => "paused" });
    input.push({ type: "pause" });
    input.push({ type: "playAgain" });
    expect(input.drain()).toEqual([{ type: "pause" }, { type: "playAgain" }]);
    expect(input.drain()).toEqual([]);
  });

  it("drops pushed events on dispose", () => {
    const input = createPlayerInput({ keyTarget: target, getScreen: () => "paused" });
    input.push({ type: "pause" });
    input.dispose();
    expect(input.drain()).toEqual([]);
  });
});
