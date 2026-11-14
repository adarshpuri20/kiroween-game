import { describe, expect, it } from "vitest";
import {
  BUBBLE_TICKS,
  EMPTY_BUBBLES,
  type BubbleModel,
  bubbleSize,
  clampBubble,
  updateBubbles,
} from "../../../game/agents/bubble-model";
import type { GameState } from "../../../game/sim/state";
import { MONSTER_ORDER } from "../../../planner/monster-types";

const CANVAS = { width: 800, height: 600 };
const ANCHORS = MONSTER_ORDER.map((_, i) => ({ x: 200 + i * 100, y: 300 }));

export function fakeState(
  tick: number,
  seqs: readonly number[],
  screen: GameState["screen"] = "playing",
  intents: readonly string[] = ["to a", "to b", "to c", "to d"],
): GameState {
  return {
    screen,
    tick,
    monsters: MONSTER_ORDER.map((name, i) => ({
      name,
      intent: intents[i] ?? "x",
      intentSeq: seqs[i] ?? 0,
    })),
  } as unknown as GameState;
}

describe("bubble model", () => {
  it("shows a bubble for exactly 90 Ticks", () => {
    let model: BubbleModel = updateBubbles(EMPTY_BUBBLES, fakeState(0, [0, 0, 0, 0]), ANCHORS, CANVAS);
    expect(model.shown[0]).toBeNull();
    model = updateBubbles(model, fakeState(1, [1, 0, 0, 0]), ANCHORS, CANVAS);
    expect(model.shown[0]?.ticksLeft).toBe(BUBBLE_TICKS);
    for (let t = 2; t <= 90; t++) {
      model = updateBubbles(model, fakeState(t, [1, 0, 0, 0]), ANCHORS, CANVAS);
      expect(model.shown[0]).not.toBeNull();
    }
    expect(model.shown[0]?.ticksLeft).toBe(1); // Tick 90 = 89 Ticks after creation
    model = updateBubbles(model, fakeState(91, [1, 0, 0, 0]), ANCHORS, CANVAS);
    expect(model.shown[0]).toBeNull();
  });

  it("replaces the bubble of a monster when its intentSeq changes again", () => {
    let model = updateBubbles(EMPTY_BUBBLES, fakeState(0, [0, 0, 0, 0]), ANCHORS, CANVAS);
    model = updateBubbles(model, fakeState(1, [1, 0, 0, 0], "playing", ["old"]), ANCHORS, CANVAS);
    model = updateBubbles(model, fakeState(50, [2, 0, 0, 0], "playing", ["new"]), ANCHORS, CANVAS);
    expect(model.shown[0]?.text).toBe("new");
    expect(model.shown[0]?.ticksLeft).toBe(BUBBLE_TICKS);
    expect(model.shown.filter((b) => b !== null)).toHaveLength(1);
  });

  it("clears all bubbles when the Screen is not playing", () => {
    let model = updateBubbles(EMPTY_BUBBLES, fakeState(0, [0, 0, 0, 0]), ANCHORS, CANVAS);
    model = updateBubbles(model, fakeState(1, [1, 1, 1, 1]), ANCHORS, CANVAS);
    expect(model.shown.every((b) => b !== null)).toBe(true);
    model = updateBubbles(model, fakeState(2, [1, 1, 1, 1], "paused"), ANCHORS, CANVAS);
    expect(model.shown.every((b) => b === null)).toBe(true);
    model = updateBubbles(model, fakeState(3, [1, 1, 1, 1], "playing"), ANCHORS, CANVAS);
    expect(model.shown.every((b) => b === null)).toBe(true);
  });

  it("does not mutate the state it reads", () => {
    const s = fakeState(1, [1, 0, 0, 0]);
    const copy = JSON.stringify(s);
    updateBubbles(EMPTY_BUBBLES, s, ANCHORS, CANVAS);
    expect(JSON.stringify(s)).toBe(copy);
  });
});

describe("clampBubble", () => {
  const b = { w: 100, h: 20 };
  it("clamps on the left", () => {
    expect(clampBubble({ x: -50, y: 300 }, b, CANVAS, 8).x).toBe(58);
  });
  it("clamps on the right", () => {
    expect(clampBubble({ x: 5000, y: 300 }, b, CANVAS, 8).x).toBe(800 - 58);
  });
  it("clamps on the top", () => {
    expect(clampBubble({ x: 400, y: -9 }, b, CANVAS, 8).y).toBe(18);
  });
  it("clamps on the bottom", () => {
    expect(clampBubble({ x: 400, y: 9999 }, b, CANVAS, 8).y).toBe(600 - 18);
  });
  it("leaves an interior point alone", () => {
    expect(clampBubble({ x: 400, y: 300 }, b, CANVAS, 8)).toEqual({ x: 400, y: 300 });
  });
  it("keeps bubble size positive", () => {
    expect(bubbleSize("abc").w).toBeGreaterThan(0);
  });
});
