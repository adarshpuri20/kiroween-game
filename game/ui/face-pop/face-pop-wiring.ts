// Connects the face pop model to a renderer and the face layer. Reads Game_State only; renderer and UI side.
// The model runs on a short beat (not every frame) because it does one Dijkstra from Woody; it also runs at once when
// the screen changes, a life is lost, or a new round starts, so a catch or a pause shows without delay.
import type { MazeIndex } from "../../../planner/maze-index";
import { DEFAULT_CONFIG } from "../../config";
import { hudRects } from "../../render/layout";
import type { Renderer } from "../../render/renderer";
import type { GameState } from "../../sim/state";
import type { FaceLayer } from "./face-pop-layer";
import { catcherIndex, faceMonsterInputs, monsterDistancesM } from "./face-pop-input";
import { EMPTY_FACE_POP, type FacePopPrev, facePopConfigFor, selectFaceCards } from "./face-pop-model";

/** Model beat in sim ticks (0.1 s at 60 Hz). */
export const FACE_POP_BEAT_TICKS = 6;

const CONFIG = facePopConfigFor(DEFAULT_CONFIG.tickRate);

export type FacePopWiring = {
  /** One call per drawn frame. Does the model work only on a beat boundary or a state change. */
  frame(renderer: Renderer, index: MazeIndex, prev: GameState, state: GameState, alpha: number): void;
  /** Drops every card (new round, back to the menu). */
  clear(): void;
  dispose(): void;
};

export function createFacePopWiring(layer: FaceLayer, reduceMotion: () => boolean): FacePopWiring {
  let model: FacePopPrev = EMPTY_FACE_POP;
  let motion: boolean | null = null;
  let lastTick = -1;
  let lastScreen: string | null = null;
  let lastEpoch = -1;
  let source: unknown = null;

  return {
    frame(renderer, index, prev, state, alpha) {
      const still = reduceMotion();
      if (still !== motion) {
        motion = still;
        layer.setReduceMotion(still);
      }
      const due =
        state.screen !== lastScreen ||
        state.resetEpoch !== lastEpoch ||
        state.tick < lastTick ||
        state.tick - lastTick >= FACE_POP_BEAT_TICKS;
      if (!due) return;
      lastTick = state.tick;
      lastScreen = state.screen;
      lastEpoch = state.resetEpoch;

      if (state.screen !== "playing" && state.screen !== "deathBeat" && state.screen !== "paused") {
        model = EMPTY_FACE_POP;
        layer.update([], renderer.size, null);
        return;
      }
      const distM = monsterDistancesM(index, state);
      const hud = hudRects(renderer.size);
      const result = selectFaceCards(
        {
          tick: state.tick,
          screen: state.screen,
          monsters: faceMonsterInputs(state, distM),
          catcher: catcherIndex(state, distM),
          layout: {
            viewport: renderer.size,
            woody: typeof renderer.woodyRect === "function" ? renderer.woodyRect(state, alpha, prev) : null,
            hud: [hud.score, hud.highScore, hud.stageName, hud.timers, hud.lives],
          },
        },
        model,
        CONFIG,
      );
      model = result.next;
      if (typeof renderer.faceSource === "function") source = renderer.faceSource();
      // No face art (the 2D fallback renderer, or no canvas): show no card rather than an empty frame.
      layer.update(source === null || source === undefined ? [] : result.cards, renderer.size, source);
    },
    clear() {
      model = EMPTY_FACE_POP;
      lastTick = -1;
      lastScreen = null;
      layer.update([], { width: 1, height: 1 }, null);
    },
    dispose() {
      layer.dispose();
    },
  };
}
