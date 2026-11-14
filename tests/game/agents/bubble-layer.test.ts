// @vitest-environment happy-dom
// monster-agents task 9.2: intent bubble layer element.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { createBubbleLayer } from "../../../game/agents/bubble-layer";
import { EMPTY_BUBBLES, updateBubbles } from "../../../game/agents/bubble-model";
import { contrastRatio, palette } from "../../../game/render/palette";
import { MONSTER_ORDER } from "../../../planner/monster-types";
import type { GameState } from "../../../game/sim/state";

const CANVAS = { width: 800, height: 600 };
const ANCHORS = MONSTER_ORDER.map((_, i) => ({ x: 200 + i * 100, y: 300 }));

function state(tick: number, seq: number): GameState {
  return {
    screen: "playing",
    tick,
    monsters: MONSTER_ORDER.map((name) => ({ name, intent: "to the corner", intentSeq: seq })),
  } as unknown as GameState;
}

const css = readFileSync("game/styles.css", "utf8");
const rule = (selector: string): string => {
  const i = css.indexOf(`${selector} {`);
  return i < 0 ? "" : css.slice(i, css.indexOf("}", i));
};

describe("bubble layer", () => {
  it("is aria-hidden, one hidden bubble per monster, outside #live-region", () => {
    document.body.innerHTML = '<div class="stage"><div id="live-region" role="status"></div></div>';
    const layer = createBubbleLayer(document);
    document.querySelector(".stage")!.appendChild(layer.element);
    expect(layer.element.id).toBe("bubble-layer");
    expect(layer.element.getAttribute("aria-hidden")).toBe("true");
    expect(layer.element.closest("#live-region")).toBeNull();
    expect(layer.bubbles).toHaveLength(4);
    expect(layer.bubbles.every((b) => b.hidden)).toBe(true);
  });

  it("uses 13 px text, a dark background and bone-white text at 4.5:1 or better", () => {
    const r = rule("#bubble-layer .bubble");
    const size = /font-size:\s*(\d+)px/.exec(r);
    expect(Number(size?.[1])).toBeGreaterThanOrEqual(12);
    expect(size?.[1]).toBe("13");
    expect(r).toContain("rgba(26, 11, 46, 0.88)");
    expect(rule("#bubble-layer")).toContain("pointer-events: none");
    expect(contrastRatio(palette.text, palette.background)).toBeGreaterThanOrEqual(4.5);
  });

  it("updates in place without creating elements and shows text and position", () => {
    const layer = createBubbleLayer(document);
    const before = [...layer.bubbles];
    let model = updateBubbles(EMPTY_BUBBLES, state(0, 0), ANCHORS, CANVAS);
    layer.update(model);
    model = updateBubbles(model, state(1, 1), ANCHORS, CANVAS);
    let created = 0;
    const observer = new MutationObserver((list) => {
      for (const m of list) created += m.addedNodes.length;
    });
    observer.observe(layer.element, { childList: true, subtree: true });
    layer.update(model);
    layer.update(model);
    observer.disconnect();
    expect(layer.element.children).toHaveLength(4);
    expect([...layer.element.children]).toEqual(before);
    expect(layer.bubbles[0]!.hidden).toBe(false);
    expect(layer.bubbles[0]!.textContent).toBe("to the corner");
    expect(layer.bubbles[0]!.style.left).toBe(`${model.shown[0]!.x}px`);
    expect(layer.bubbles[0]!.style.borderColor).not.toBe("");
    expect(created).toBe(0);
    layer.update(updateBubbles(model, { ...state(2, 1), screen: "paused" } as GameState, ANCHORS, CANVAS));
    expect(layer.bubbles.every((b) => b.hidden)).toBe(true);
  });

  it("has no transition under Reduce_Motion", () => {
    const layer = createBubbleLayer(document);
    layer.setReduceMotion(true);
    expect(layer.bubbles.every((b) => b.style.transition === "none")).toBe(true);
    expect(rule(".reduce-motion #bubble-layer .bubble,\n#bubble-layer.reduce-motion .bubble")).toContain("transition: none");
    layer.setReduceMotion(false);
    expect(layer.bubbles.every((b) => b.style.transition === "")).toBe(true);
  });
});
