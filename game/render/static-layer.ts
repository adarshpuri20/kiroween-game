// Static street layer: drawn once per resize into an offscreen canvas.
// `shadowBlur` is used here and nowhere else.

import type { Maze } from '../../maze/types';
import { palette } from './palette';
import { toScreen, type FitTransform } from './layout';

export type LayerCanvas = {
  width: number;
  height: number;
  getContext(kind: '2d'): CanvasRenderingContext2D | null;
};

export type CanvasFactory = (width: number, height: number) => LayerCanvas;

export type StaticLayer = {
  canvas: LayerCanvas;
  /** CSS-pixel size the layer was built for. */
  cssWidth: number;
  cssHeight: number;
};

/** Street width in metres (the drawn width scales with the Maze fit, with a pixel floor). */
const STREET_METRES = 9;
const GLOW_EXTRA = 8;

function tracePolylines(ctx: CanvasRenderingContext2D, maze: Maze, t: FitTransform): void {
  ctx.beginPath();
  for (const corridor of maze.corridors) {
    corridor.polyline.forEach(([x, y], i) => {
      const p = toScreen(t, x, y);
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    });
  }
}

/** Draw the glow and the dark street core of every Corridor onto `ctx` (CSS pixels). */
export function drawStreets(ctx: CanvasRenderingContext2D, maze: Maze, t: FitTransform): void {
  const core = Math.max(6, STREET_METRES * t.scale);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  ctx.save();
  ctx.strokeStyle = palette.streetGlow;
  ctx.shadowColor = palette.streetGlow;
  ctx.shadowBlur = 14;
  ctx.globalAlpha = 0.55;
  ctx.lineWidth = core + GLOW_EXTRA;
  tracePolylines(ctx, maze, t);
  ctx.stroke();
  ctx.restore();

  ctx.save();
  ctx.strokeStyle = palette.streetCore;
  ctx.lineWidth = core;
  tracePolylines(ctx, maze, t);
  ctx.stroke();
  ctx.restore();
}

/**
 * Build the static layer. The buffer is `css size * dpr`; the context is scaled by `dpr`
 * so drawing happens in CSS pixels. Returns null if no 2D context is available.
 */
export function buildStaticLayer(
  maze: Maze,
  t: FitTransform,
  cssWidth: number,
  cssHeight: number,
  dpr: number,
  createCanvas: CanvasFactory,
): StaticLayer | null {
  const canvas = createCanvas(Math.max(1, Math.round(cssWidth * dpr)), Math.max(1, Math.round(cssHeight * dpr)));
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  drawStreets(ctx, maze, t);
  return { canvas, cssWidth, cssHeight };
}

/** Blit the cached layer onto the frame context, in CSS pixels. */
export function drawStaticLayer(ctx: CanvasRenderingContext2D, layer: StaticLayer): void {
  ctx.drawImage(layer.canvas as unknown as CanvasImageSource, 0, 0, layer.cssWidth, layer.cssHeight);
}
