// Heads-up display: score, high score, lives, Stage name and the frightened timer.
// Draws with canvas calls only. Sizes are in CSS pixels.
import type { GameConfig } from "../config";
import { ticks } from "../config";
import type { GameState } from "../sim/state";
import { palette } from "./palette";
import type { CanvasSize } from "./layout";

export const HUD_FONT = "18px sans-serif";
const HEART_COLOUR = "#ff6f91";

/** Fraction of the frightened bar that is left, from 0 to 1. */
export function frightenedFraction(state: GameState, config: GameConfig): number {
  const total = ticks(config, config.seconds.frightened);
  if (total <= 0) return 0;
  return Math.min(1, Math.max(0, state.timers.frightened / total));
}

/** Seconds of frightened time left, rounded up. */
export function frightenedSecondsLeft(state: GameState, config: GameConfig): number {
  return Math.ceil(Math.max(0, state.timers.frightened) / config.tickRate);
}

function drawHeart(ctx: CanvasRenderingContext2D, x: number, y: number, size: number): void {
  const s = size / 2;
  ctx.fillStyle = HEART_COLOUR;
  ctx.beginPath();
  ctx.moveTo(x, y + s * 0.9);
  ctx.bezierCurveTo(x - s * 1.4, y - s * 0.1, x - s * 0.6, y - s * 1.1, x, y - s * 0.35);
  ctx.bezierCurveTo(x + s * 0.6, y - s * 1.1, x + s * 1.4, y - s * 0.1, x, y + s * 0.9);
  ctx.closePath();
  ctx.fill();
}

/**
 * Draws the HUD. Lives show as hearts plus the number, so the count is
 * readable without colour. The frightened text and bar appear only while
 * `timers.frightened > 0`.
 */
export function drawHud(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  stageName: string,
  size: CanvasSize,
  config: GameConfig,
): void {
  ctx.save();
  ctx.font = HUD_FONT;
  ctx.fillStyle = palette.text;
  ctx.textBaseline = "top";

  ctx.textAlign = "left";
  ctx.fillText(`Score ${state.score}`, 16, 12);
  ctx.fillText(`High score ${state.highScore}`, 16, 36);

  ctx.textAlign = "center";
  ctx.fillText(stageName, size.width / 2, 12);

  ctx.textAlign = "right";
  ctx.fillText(`Lives ${state.lives}`, size.width - 16, 12);
  const shown = Math.max(0, Math.min(state.lives, 10));
  for (let i = 0; i < shown; i++) {
    drawHeart(ctx, size.width - 20 - i * 22, 54, 18);
  }

  if (state.timers.frightened > 0) {
    const barW = 160;
    const barH = 10;
    const x = size.width / 2 - barW / 2;
    const y = 40;
    ctx.fillStyle = palette.text;
    ctx.textAlign = "center";
    ctx.fillText(`Frightened ${frightenedSecondsLeft(state, config)}s`, size.width / 2, y - 2 + 0);
    ctx.strokeStyle = palette.text;
    ctx.lineWidth = 1;
    ctx.strokeRect(x, y + 22, barW, barH);
    ctx.fillStyle = palette.frightenedWolfy;
    ctx.fillRect(x, y + 22, barW * frightenedFraction(state, config), barH);
  }
  ctx.restore();
}
