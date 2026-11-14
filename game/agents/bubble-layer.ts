// Intent bubble layer (DOM). One reusable element per monster, updated in place; never created per frame.
// Outside #live-region and aria-hidden: bubbles are decoration, the live region announces nothing for them.
import { MONSTER_ORDER } from "../../planner/monster-types";
import { palette } from "../render/palette";
import type { BubbleModel } from "./bubble-model";

/** Border colour per monster slot (MONSTER_ORDER); matches the ground disc colours in render3d/readability. */
const BORDER_COLOURS: readonly string[] = [palette.wolfy, palette.drac, palette.mummie, palette.franky];

export const BUBBLE_LAYER_ID = "bubble-layer";
export const BUBBLE_CLASS = "bubble";

export type BubbleLayer = {
  element: HTMLDivElement;
  bubbles: readonly HTMLDivElement[];
  update(model: BubbleModel): void;
  /** Reduce_Motion on: bubbles toggle `hidden` with no transition (13.7). */
  setReduceMotion(on: boolean): void;
};

export function createBubbleLayer(doc: Document, existing?: HTMLDivElement | null): BubbleLayer {
  const element = existing ?? doc.createElement("div");
  element.id = BUBBLE_LAYER_ID;
  element.setAttribute("aria-hidden", "true");
  const bubbles = MONSTER_ORDER.map((name, i) => {
    const b = doc.createElement("div");
    b.className = `${BUBBLE_CLASS} ${BUBBLE_CLASS}--${name}`;
    b.style.borderColor = BORDER_COLOURS[i] ?? "#ffffff";
    b.hidden = true;
    element.appendChild(b);
    return b;
  });
  const lastText: string[] = bubbles.map(() => "");

  return {
    element,
    bubbles,
    update(model) {
      bubbles.forEach((b, i) => {
        const shown = model.shown.find((v) => v !== null && v.monster === MONSTER_ORDER[i]) ?? null;
        if (shown === null) {
          if (!b.hidden) b.hidden = true;
          return;
        }
        if (lastText[i] !== shown.text) {
          b.textContent = shown.text;
          lastText[i] = shown.text;
        }
        b.style.left = `${shown.x}px`;
        b.style.top = `${shown.y}px`;
        if (b.hidden) b.hidden = false;
      });
    },
    setReduceMotion(on) {
      for (const b of bubbles) b.style.transition = on ? "none" : "";
      element.classList.toggle("reduce-motion", on);
    },
  };
}
