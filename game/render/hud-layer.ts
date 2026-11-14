// Shared HUD + overlay entry point for Renderer_2D and the Renderer_3D overlay canvas.
import type { GameConfig } from "../config";
import type { GameState } from "../sim/state";
import { drawHud } from "./hud";
import type { CanvasSize } from "./layout";
import { drawOverlay } from "./overlays";

export const HUD_STRIP_COLOUR = "rgba(26, 11, 46, 0.72)";
export const HUD_STRIP_HEIGHT = 56;

/**
 * Draws the HUD then the screen overlay. When `overlayStrip` is true (Renderer_3D only),
 * a semi-opaque dark strip is drawn first behind the top band so text contrast does not
 * depend on the 3D scene behind it.
 */
export function drawHudLayer(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  stageName: string,
  size: CanvasSize,
  config: GameConfig,
  overlayStrip = false,
): void {
  if (overlayStrip) {
    ctx.save();
    ctx.fillStyle = HUD_STRIP_COLOUR;
    ctx.fillRect(0, 0, size.width, HUD_STRIP_HEIGHT);
    ctx.restore();
  }
  drawHud(ctx, state, stageName, size, config);
  drawOverlay(ctx, state, stageName, size, config);
}
