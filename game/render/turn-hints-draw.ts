// Turn_Hints drawing (play-feel Requirement 4), shared by the 3D renderer (on its HUD canvas) and the 2D renderer.
// Each hint is a key-cap: a dark rounded square with a white arrow, 26 CSS px (>= 18 px), drawn where the street
// leaves the junction. The buffered arrow's cap is larger with a gold rim; the others dim. A 0.2 s fade, none under
// Reduce motion.
import type { Vec } from "../../planner/types";
import type { Arrow } from "../sim/compass";
import type { HintModel } from "../sim/turn-hints";

export const KEYCAP_PX = 26;
export const HIGHLIGHT_SCALE = 1.3;
export const DIM_ALPHA = 0.45;
export const FADE_S = 0.2;

export type HintFader = {
  /** The model to draw and its opacity at time `tSec`. */
  step(model: HintModel | null, tSec: number, reduceMotion: boolean): { model: HintModel | null; opacity: number };
};

/** Fades hints in when a model appears and out (keeping the last model) when it goes. */
export function createHintFader(): HintFader {
  let shown: HintModel | null = null;
  let opacity = 0;
  let lastT: number | null = null;
  return {
    step(model, tSec, reduceMotion) {
      const dt = lastT === null ? 0 : Math.max(0, tSec - lastT);
      lastT = tSec;
      if (model !== null && shown !== null && model.junctionId !== shown.junctionId) opacity = 0; // a new junction
      if (model !== null) shown = model;
      const target = model !== null ? 1 : 0;
      opacity = reduceMotion ? target : target > opacity ? Math.min(target, opacity + dt / FADE_S) : Math.max(target, opacity - dt / FADE_S);
      if (opacity <= 0 && model === null) shown = null;
      return { model: shown, opacity };
    },
  };
}

const ROTATION: Record<Arrow, number> = { up: 0, right: Math.PI / 2, down: Math.PI, left: -Math.PI / 2 };

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** One key-cap centred at (cx, cy). */
export function drawKeycap(ctx: CanvasRenderingContext2D, cx: number, cy: number, arrow: Arrow, size: number, highlighted: boolean): void {
  const h = size / 2;
  ctx.save();
  roundRect(ctx, cx - h, cy - h, size, size, size * 0.22);
  ctx.fillStyle = "rgba(12, 10, 24, 0.9)";
  ctx.fill();
  ctx.lineWidth = highlighted ? 3 : 2;
  ctx.strokeStyle = highlighted ? "#ffcf4a" : "rgba(255, 255, 255, 0.9)";
  ctx.stroke();
  ctx.translate(cx, cy);
  ctx.rotate(ROTATION[arrow]);
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.moveTo(0, -size * 0.3);
  ctx.lineTo(size * 0.24, -size * 0.02);
  ctx.lineTo(size * 0.09, -size * 0.02);
  ctx.lineTo(size * 0.09, size * 0.28);
  ctx.lineTo(-size * 0.09, size * 0.28);
  ctx.lineTo(-size * 0.09, -size * 0.02);
  ctx.lineTo(-size * 0.24, -size * 0.02);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/**
 * Draws every hint of `model` at `project(hint.at)` (canvas CSS px; null: off screen). Caps for one street sit side
 * by side. Returns the number of caps drawn.
 */
export function drawTurnHints(
  ctx: CanvasRenderingContext2D, model: HintModel, opacity: number, project: (v: Vec) => { x: number; y: number } | null,
): number {
  if (!(opacity > 0)) return 0;
  let drawn = 0;
  ctx.save();
  for (const hint of model.hints) {
    const p = project(hint.at);
    if (p === null) continue;
    const marked = model.buffered !== null && hint.arrows.includes(model.buffered);
    const dim = model.buffered !== null && !marked;
    const size = marked ? KEYCAP_PX * HIGHLIGHT_SCALE : KEYCAP_PX;
    const gap = 4;
    const width = hint.arrows.length * size + (hint.arrows.length - 1) * gap;
    ctx.globalAlpha = opacity * (dim ? DIM_ALPHA : 1);
    hint.arrows.forEach((arrow, k) => {
      drawKeycap(ctx, p.x - width / 2 + size / 2 + k * (size + gap), p.y, arrow, size, marked);
      drawn += 1;
    });
  }
  ctx.restore();
  return drawn;
}
