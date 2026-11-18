// Screen overlays and the attribution label. Canvas calls only, sizes in CSS pixels.
import { ticks, type GameConfig } from "../config";
import { countdownTicks, type GameState } from "../sim/state";
import type { CanvasSize } from "./layout";
import { NEW_HIGH_SCORE_TEXT } from "../messages";
import { palette } from "./palette";

export { NEW_HIGH_SCORE_TEXT } from "../messages";

export const ATTRIBUTION_TEXT = "\u00a9 OpenStreetMap contributors";
export const PAUSED_TEXT = "Paused. Press P or Esc to resume.";

export function drawDim(ctx: CanvasRenderingContext2D, size: CanvasSize): void {
  ctx.fillStyle = "rgba(26, 11, 46, 0.72)";
  ctx.fillRect(0, 0, size.width, size.height);
}

function lines(ctx: CanvasRenderingContext2D, size: CanvasSize, entries: { text: string; font: string }[]): void {
  ctx.fillStyle = palette.text;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const gap = 44;
  const top = size.height / 2 - ((entries.length - 1) * gap) / 2;
  entries.forEach((e, i) => {
    ctx.font = e.font;
    ctx.fillText(e.text, size.width / 2, top + i * gap);
  });
}

/** The number shown during the countdown: 3, 2, 1, from the remaining countdown Ticks. */
export function countdownNumber(state: GameState, config: GameConfig): number {
  const per = config.tickRate * config.seconds.countdownStep;
  return Math.max(1, Math.ceil(state.timers.countdown / per));
}

export function drawCountdown(ctx: CanvasRenderingContext2D, state: GameState, size: CanvasSize, config: GameConfig): void {
  ctx.save();
  lines(ctx, size, [{ text: String(countdownNumber(state, config)), font: "bold 120px sans-serif" }]);
  ctx.restore();
}

/** The number in "Respawning in N" during the catch beat: 3 at the start, then the countdown shows 2 and 1. */
export function respawnNumber(state: GameState, config: GameConfig): number {
  const beat = Math.max(1, ticks(config, config.seconds.deathBeat));
  const per = Math.max(1, config.tickRate * config.seconds.countdownStep);
  const afterBeat = Math.max(0, countdownTicks(config) - beat);
  return Math.max(1, Math.ceil((state.timers.deathBeat + afterBeat) / per));
}

export function respawnText(n: number): string {
  return `Respawning in ${n}`;
}

/** Catch beat text. Nothing on the last life: the defeat banner follows at once. A dark band keeps the contrast. */
export function drawRespawn(ctx: CanvasRenderingContext2D, state: GameState, size: CanvasSize, config: GameConfig): void {
  if (state.lives <= 0) return;
  ctx.save();
  ctx.fillStyle = "rgba(26, 11, 46, 0.72)";
  ctx.fillRect(0, size.height / 2 - 60, size.width, 120);
  lines(ctx, size, [{ text: respawnText(respawnNumber(state, config)), font: "bold 64px sans-serif" }]);
  ctx.restore();
}

export function drawPaused(ctx: CanvasRenderingContext2D, size: CanvasSize): void {
  ctx.save();
  drawDim(ctx, size);
  lines(ctx, size, [{ text: PAUSED_TEXT, font: "bold 28px sans-serif" }]);
  ctx.restore();
}

export function drawStageCleared(ctx: CanvasRenderingContext2D, state: GameState, stageName: string, size: CanvasSize): void {
  ctx.save();
  drawDim(ctx, size);
  lines(ctx, size, [
    { text: "Stage cleared!", font: "bold 48px sans-serif" },
    { text: `Score ${state.score}`, font: "28px sans-serif" },
    { text: stageName, font: "24px sans-serif" },
  ]);
  ctx.restore();
}

/** The high score shown on game over. It is never lower than the final score. */
export function shownHighScore(state: GameState): number {
  return Math.max(state.highScore, state.score);
}

export function drawGameOver(ctx: CanvasRenderingContext2D, state: GameState, stageName: string, size: CanvasSize): void {
  ctx.save();
  drawDim(ctx, size);
  const entries = [
    { text: "Game over", font: "bold 48px sans-serif" },
    { text: `Final score ${state.score}`, font: "28px sans-serif" },
    { text: `High score ${shownHighScore(state)}`, font: "28px sans-serif" },
    { text: stageName, font: "24px sans-serif" },
  ];
  if (state.score > state.highScoreAtStart) {
    entries.push({ text: NEW_HIGH_SCORE_TEXT, font: "bold 32px sans-serif" });
  }
  lines(ctx, size, entries);
  ctx.restore();
}

/** Draws the overlay that belongs to the current Screen, if any. */
export function drawOverlay(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  stageName: string,
  size: CanvasSize,
  config: GameConfig,
): void {
  switch (state.screen) {
    case "countdown":
      drawCountdown(ctx, state, size, config);
      break;
    case "deathBeat":
      drawRespawn(ctx, state, size, config);
      break;
    case "paused":
      drawPaused(ctx, size);
      break;
    case "stageCleared":
    case "gameOver":
      // The HTML panel shows the result text; the canvas only dims.
      ctx.save();
      drawDim(ctx, size);
      ctx.restore();
      break;
    default:
      break;
  }
}

/** Attribution label, bottom-right, 14 px, palette text colour. Drawn on every Screen. */
export function drawAttribution(ctx: CanvasRenderingContext2D, size: CanvasSize = { width: ctx.canvas.width, height: ctx.canvas.height }): void {
  ctx.save();
  ctx.font = "14px sans-serif";
  ctx.fillStyle = palette.text;
  ctx.textAlign = "right";
  ctx.textBaseline = "bottom";
  ctx.fillText(ATTRIBUTION_TEXT, size.width - 8, size.height - 8);
  ctx.restore();
}
