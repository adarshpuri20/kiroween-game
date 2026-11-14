// Maze-to-canvas fit. Pure, no I/O.

/** Local_Plane extent in metres; y points north. */
export type Extent = { minX: number; minY: number; maxX: number; maxY: number };

export type CanvasSize = { width: number; height: number };

/** A single number is the margin on all sides; an object sets the top separately (room for the HUD). */
export type Margin = number | { side: number; top: number; bottom?: number };

export type FitTransform = { scale: number; offsetX: number; offsetY: number };

function resolveMargin(margin: Margin): { side: number; top: number; bottom: number } {
  if (typeof margin === 'number') return { side: margin, top: margin, bottom: margin };
  return { side: margin.side, top: margin.top, bottom: margin.bottom ?? margin.side };
}

/**
 * Fit the extent inside the canvas (CSS pixels), centred, aspect ratio kept, y flipped.
 * Screen x = x * scale + offsetX; screen y = offsetY - y * scale.
 * A degenerate extent or a canvas smaller than its margins gives scale 0 (never NaN).
 */
export function fitTransform(extent: Extent, canvasCss: CanvasSize, margin: Margin): FitTransform {
  const m = resolveMargin(margin);
  const w = extent.maxX - extent.minX;
  const h = extent.maxY - extent.minY;
  const availW = canvasCss.width - 2 * m.side;
  const availH = canvasCss.height - m.top - m.bottom;

  const candidates: number[] = [];
  if (w > 0) candidates.push(availW / w);
  if (h > 0) candidates.push(availH / h);
  const scale = candidates.length > 0 ? Math.max(0, Math.min(...candidates)) : 0;

  const centreX = m.side + availW / 2;
  const centreY = m.top + availH / 2;
  const midX = (extent.minX + extent.maxX) / 2;
  const midY = (extent.minY + extent.maxY) / 2;
  return {
    scale,
    offsetX: centreX - midX * scale,
    offsetY: centreY + midY * scale,
  };
}

/** Map a Local_Plane point to canvas CSS pixels. */
export function toScreen(t: FitTransform, x: number, y: number): { x: number; y: number } {
  return { x: x * t.scale + t.offsetX, y: t.offsetY - y * t.scale };
}
