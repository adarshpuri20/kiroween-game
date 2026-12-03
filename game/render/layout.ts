// Maze-to-canvas fit. Pure, no I/O.

/** Local_Plane extent in metres; y points north. */
export type Extent = { minX: number; minY: number; maxX: number; maxY: number };

export type CanvasSize = { width: number; height: number };

/** A single number is the margin on all sides; an object sets the top separately (room for the HUD). */
export type Margin = number | { side: number; top: number; bottom?: number };

/** `yawDeg` (play-feel 3.3): points are first turned into the screen axes of a camera at that Grid_Yaw. */
export type FitTransform = { scale: number; offsetX: number; offsetY: number; yawDeg?: number };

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

export type Rect = { x: number; y: number; width: number; height: number };

/**
 * Below this canvas width (CSS px) the HUD switches to its compact layout: score and lives on the first two rows,
 * then the Stage name, the agents badge and the frightened timer each on their own centred row, so nothing sits side
 * by side in the middle of a narrow window. styles.css has the matching `@media (max-width: 719.98px)` block.
 */
export const COMPACT_HUD_MAX_WIDTH = 720;
/** Row tops (CSS px) of the compact layout; styles.css repeats BADGE_Y, BANNER_Y and INTRO_Y. */
export const COMPACT_HUD = { STAGE_NAME_Y: 66, BADGE_Y: 94, TIMERS_Y: 124, BANNER_Y: 166, INTRO_Y: 222 } as const;
/** Left edge of the lives block in the compact layout: just right of the 190 px high-score row. */
const COMPACT_LIVES_X = 210;

/** True when the canvas is narrow enough for the compact HUD. Pure. */
export function isCompactHud(canvas: CanvasSize): boolean {
  return canvas.width < COMPACT_HUD_MAX_WIDTH;
}

/** Most hearts that fit in the lives block (never fewer than 1; 10 in the wide layout). Pure. */
export function heartCapacity(canvas: CanvasSize): number {
  if (!isCompactHud(canvas)) return 10;
  // Heart i is centred at width - 20 - 22 i and is about 26 px wide; keep its left edge right of COMPACT_LIVES_X.
  return Math.max(1, Math.min(10, Math.floor((canvas.width - 20 - 13 - COMPACT_LIVES_X) / 22) + 1));
}

/** Agents badge rectangle (CSS px): second HUD row, right of the centre timer (compact: its own centred row). */
export function badgeRect(canvas: CanvasSize): Rect {
  if (isCompactHud(canvas)) return { x: canvas.width / 2 - 70, y: COMPACT_HUD.BADGE_Y, width: 140, height: 24 };
  return { x: canvas.width / 2 + 100, y: 38, width: 140, height: 24 };
}

/**
 * Introduction prompt box (CSS px, task 2.7), worst case: top centre, below the announcer banner (which ends near
 * y = 118), at most 40% of the stage width (so it stays clear of the 25%-wide face cards at the edges), 64 px high.
 */
export function introPromptRect(canvas: CanvasSize): Rect {
  if (isCompactHud(canvas)) {
    const width = canvas.width * 0.8;
    return { x: (canvas.width - width) / 2, y: COMPACT_HUD.INTRO_Y, width, height: 64 };
  }
  const width = canvas.width * 0.4;
  return { x: (canvas.width - width) / 2, y: 128, width, height: 64 };
}

/**
 * Castle key-art card (CSS px, task 2.10, Gate H finding 2): left edge, just under the HUD rows (the score rows end at
 * y = 58; the lives, hearts and agents badge are on the right and in the middle), square, 12% of the stage width
 * clamped to 96 to 200 px. The card's CSS is built from these numbers (castle-card.ts).
 */
export const CASTLE_CARD_BOX = { left: 16, top: 72, widthShare: 0.12, minSide: 96, maxSide: 200 } as const;

export function castleCardRect(canvas: CanvasSize): Rect {
  const b = CASTLE_CARD_BOX;
  // The compact layout hides the decorative card (styles.css), so it takes no room.
  if (isCompactHud(canvas)) return { x: b.left, y: b.top, width: 0, height: 0 };
  const side = Math.min(b.maxSide, Math.max(b.minSide, canvas.width * b.widthShare));
  return { x: b.left, y: b.top, width: side, height: side };
}

/** Rectangles (CSS px) of what hud.ts draws, with room for the widest expected text. */
export function hudRects(canvas: CanvasSize): {
  score: Rect;
  highScore: Rect;
  stageName: Rect;
  timers: Rect;
  lives: Rect;
} {
  const w = canvas.width;
  if (isCompactHud(canvas)) {
    return {
      score: { x: 16, y: 12, width: 150, height: 22 },
      highScore: { x: 16, y: 36, width: 190, height: 22 },
      stageName: { x: 16, y: COMPACT_HUD.STAGE_NAME_Y, width: Math.max(0, w - 32), height: 22 },
      timers: { x: w / 2 - 80, y: COMPACT_HUD.TIMERS_Y, width: 160, height: 34 },
      lives: { x: COMPACT_LIVES_X, y: 12, width: Math.max(0, w - 16 - COMPACT_LIVES_X), height: 54 },
    };
  }
  return {
    score: { x: 16, y: 12, width: 150, height: 22 },
    highScore: { x: 16, y: 36, width: 190, height: 22 },
    stageName: { x: w / 2 - 120, y: 12, width: 240, height: 22 },
    timers: { x: w / 2 - 80, y: 38, width: 160, height: 34 },
    // "Lives n" text plus up to ten hearts.
    lives: { x: w - 232, y: 12, width: 224, height: 54 },
  };
}

/** True when two rectangles share area (touching edges do not count). */
export function rectsOverlap(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}

/** Map a Local_Plane point to canvas CSS pixels. */
export function toScreen(t: FitTransform, x: number, y: number): { x: number; y: number } {
  if (t.yawDeg) {
    const a = (t.yawDeg * Math.PI) / 180;
    const c = Math.cos(a);
    const s = Math.sin(a);
    const rx = x * c + y * s;
    y = -x * s + y * c;
    x = rx;
  }
  return { x: x * t.scale + t.offsetX, y: t.offsetY - y * t.scale };
}
