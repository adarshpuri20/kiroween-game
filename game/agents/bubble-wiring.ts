// Connects the bubble model to a renderer's anchors and the bubble layer. Reads Game_State only.
import type { Renderer } from "../render/renderer";
import type { GameState } from "../sim/state";
import { EMPTY_BUBBLES, updateBubbles, type BubbleModel } from "./bubble-model";
import type { BubbleLayer } from "./bubble-layer";

export type BubbleWiring = {
  /** One call per drawn frame. Anchors come from `renderer`; Intents from `state`. */
  frame(renderer: Renderer, prev: GameState, state: GameState, alpha: number): void;
  /** Drops every bubble (new round, back to the menu). */
  clear(): void;
};

export function createBubbleWiring(layer: BubbleLayer, reduceMotion: () => boolean): BubbleWiring {
  let model: BubbleModel = EMPTY_BUBBLES;
  let motion: boolean | null = null;
  return {
    frame(renderer, prev, state, alpha) {
      const still = reduceMotion();
      if (still !== motion) {
        motion = still;
        layer.setReduceMotion(still);
      }
      const anchors = typeof renderer.monsterAnchors === "function" ? renderer.monsterAnchors(state, alpha, prev) : [];
      model = updateBubbles(model, state, anchors, renderer.size);
      layer.update(model);
    },
    clear() {
      model = EMPTY_BUBBLES;
      layer.update({ ...EMPTY_BUBBLES, shown: [] });
    },
  };
}
