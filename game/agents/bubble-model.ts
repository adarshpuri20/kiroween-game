// Intent bubble model (pure). Reads Game_State, writes nothing to it, no clock, no randomness.
import type { MonsterName } from "../../planner/monster-types";
import type { CanvasSize } from "../render/layout";
import type { GameState } from "../sim/state";

export type Anchor = { x: number; y: number };

/** A bubble lives 1.5 s: 90 Ticks at 60 Hz (13.1). */
export const BUBBLE_TICKS = 90;
export const BUBBLE_MARGIN = 8;
const BUBBLE_HEIGHT = 24;
const BUBBLE_CHAR_WIDTH = 7.5;
const BUBBLE_PAD = 16;
const BUBBLE_GAP = 6;

export type BubbleView = {
  monster: MonsterName;
  text: string;
  x: number; // clamped CSS px, bubble centre
  y: number;
  ticksLeft: number;
};

export type BubbleModel = {
  seen: readonly number[]; // last intentSeq handled, per monster
  tick: number; // Game_State tick at the last update
  texts: readonly string[]; // live bubble text per monster ("" = none)
  left: readonly number[]; // Ticks left per monster (0 = none)
  shown: readonly (BubbleView | null)[]; // null: no bubble, or anchor unavailable
};

export const EMPTY_BUBBLES: BubbleModel = { seen: [], tick: 0, texts: [], left: [], shown: [] };

export function bubbleSize(text: string): { w: number; h: number } {
  return { w: text.length * BUBBLE_CHAR_WIDTH + BUBBLE_PAD, h: BUBBLE_HEIGHT };
}

function clampAxis(centre: number, size: number, extent: number, margin: number): number {
  const lo = margin + size / 2;
  const hi = extent - margin - size / 2;
  if (lo > hi) return extent / 2; // bubble wider than the canvas: centre it
  return Math.min(hi, Math.max(lo, centre));
}

/** Moves a bubble centre inward so the whole bubble stays inside [margin, canvas - margin] (13.6). */
export function clampBubble(
  anchor: Anchor,
  bubble: { w: number; h: number },
  canvas: CanvasSize,
  margin: number = BUBBLE_MARGIN,
): Anchor {
  return {
    x: clampAxis(anchor.x, bubble.w, canvas.width, margin),
    y: clampAxis(anchor.y, bubble.h, canvas.height, margin),
  };
}

/**
 * One update per frame or Tick. A new bubble starts when a monster's intentSeq changes while
 * the Screen is playing (13.1) and replaces that monster's bubble (13.2). All clear when the
 * Screen is not playing (13.8). The anchor is the point above the monster's head.
 */
export function updateBubbles(
  model: BubbleModel,
  state: GameState,
  anchors: readonly (Anchor | null)[],
  canvas: CanvasSize,
): BubbleModel {
  const playing = state.screen === "playing";
  const elapsed = Math.max(0, state.tick - model.tick);
  const seen: number[] = [];
  const texts: string[] = [];
  const left: number[] = [];
  const shown: (BubbleView | null)[] = [];

  state.monsters.forEach((m, i) => {
    seen.push(m.intentSeq);
    let text = model.texts[i] ?? "";
    let ticks = Math.max(0, (model.left[i] ?? 0) - elapsed);
    if (!playing) {
      text = "";
      ticks = 0;
    } else if (m.intentSeq !== (model.seen[i] ?? 0) && m.intent !== "") {
      text = m.intent;
      ticks = BUBBLE_TICKS;
    }
    if (ticks <= 0) {
      text = "";
      ticks = 0;
    }
    texts.push(text);
    left.push(ticks);

    const anchor = anchors[i] ?? null;
    if (ticks === 0 || anchor === null) {
      shown.push(null);
      return;
    }
    const size = bubbleSize(text);
    const c = clampBubble({ x: anchor.x, y: anchor.y - BUBBLE_GAP - size.h / 2 }, size, canvas);
    shown.push({ monster: m.name, text, x: c.x, y: c.y, ticksLeft: ticks });
  });

  return { seen, tick: state.tick, texts, left, shown };
}
