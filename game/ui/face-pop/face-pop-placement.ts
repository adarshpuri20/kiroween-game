// Face card placement (pure). Picks a screen edge or corner rectangle for a card so that it overlaps none of
// Woody's projected screen rectangle, the HUD rectangles or the cards already placed. No clock, no randomness,
// no DOM. Renderer-side only: nothing here reads or writes the simulation.
import { type CanvasSize, type Rect, rectsOverlap } from "../../render/layout";

export type FaceEdge = "left" | "right" | "top-left" | "top-right" | "bottom-left" | "bottom-right";

/** Candidate edges in fixed order. The order is the deterministic tie-break of `placeCard`. */
export const FACE_EDGES: readonly FaceEdge[] = [
  "left",
  "right",
  "bottom-left",
  "bottom-right",
  "top-left",
  "top-right",
];

/** Card height at the 864 px reference viewport height (proposal, Forest to confirm; design range 160 to 220). */
export const FACE_CARD_HEIGHT_REF = 190;
export const FACE_CARD_REF_VIEWPORT_HEIGHT = 864;
/** A card never exceeds this share of the viewport width (design: 25%). */
export const FACE_CARD_MAX_WIDTH_SHARE = 0.25;
/** Gap between a card and the viewport edge, in CSS px. */
export const FACE_CARD_MARGIN = 16;
/** Free space kept between a card and Woody, the HUD rectangles and the other card, in CSS px. */
export const FACE_CARD_CLEARANCE = 8;

export type PlacementContext = {
  viewport: CanvasSize;
  /** Woody's projected screen rectangle in CSS px; null when it cannot be projected. */
  woody: Rect | null;
  /** HUD rectangles to keep clear: score, high score and lives (`hudRects` in game/render/layout.ts). */
  hud: readonly Rect[];
};

/** Card size in CSS px: square, height scaled with the viewport height, width capped at 25% of the width. */
export function faceCardSize(viewport: CanvasSize): { width: number; height: number } {
  const height = Math.max(0, Math.round((FACE_CARD_HEIGHT_REF * viewport.height) / FACE_CARD_REF_VIEWPORT_HEIGHT));
  const width = Math.min(height, Math.floor(viewport.width * FACE_CARD_MAX_WIDTH_SHARE));
  return { width, height };
}

/** The rectangle a card occupies at an edge, in CSS px. */
export function faceCardRect(edge: FaceEdge, viewport: CanvasSize): Rect {
  const { width, height } = faceCardSize(viewport);
  const m = FACE_CARD_MARGIN;
  const x = edge === "left" || edge === "top-left" || edge === "bottom-left" ? m : viewport.width - m - width;
  let y: number;
  if (edge === "top-left" || edge === "top-right") y = m;
  else if (edge === "bottom-left" || edge === "bottom-right") y = viewport.height - m - height;
  else y = Math.round((viewport.height - height) / 2);
  return { x, y, width, height };
}

function inflate(r: Rect, by: number): Rect {
  return { x: r.x - by, y: r.y - by, width: r.width + 2 * by, height: r.height + 2 * by };
}

function insideViewport(r: Rect, viewport: CanvasSize): boolean {
  return r.width > 0 && r.height > 0 && r.x >= 0 && r.y >= 0 && r.x + r.width <= viewport.width && r.y + r.height <= viewport.height;
}

function centreDistanceSq(a: Rect, b: Rect): number {
  const dx = a.x + a.width / 2 - (b.x + b.width / 2);
  const dy = a.y + a.height / 2 - (b.y + b.height / 2);
  return dx * dx + dy * dy;
}

/** True when the card rectangle fits the viewport and keeps clear of every blocker (with clearance). */
export function isEdgeFree(edge: FaceEdge, ctx: PlacementContext, taken: readonly Rect[]): boolean {
  const rect = faceCardRect(edge, ctx.viewport);
  if (!insideViewport(rect, ctx.viewport)) return false;
  const blockers = ctx.woody === null ? [...ctx.hud, ...taken] : [ctx.woody, ...ctx.hud, ...taken];
  return blockers.every((b) => !rectsOverlap(rect, inflate(b, FACE_CARD_CLEARANCE)));
}

/**
 * Chooses an edge for one card, or null when no allowed spot exists (the caller then shows no card rather than
 * overlap). `preferred` (the edge used last beat) wins when still free, so a card does not jump between edges.
 * Otherwise the free edge farthest from Woody wins; ties go to the earlier entry of FACE_EDGES.
 */
export function placeCard(
  ctx: PlacementContext,
  taken: readonly Rect[],
  preferred: FaceEdge | null,
): FaceEdge | null {
  if (preferred !== null && isEdgeFree(preferred, ctx, taken)) return preferred;
  const free = FACE_EDGES.filter((e) => isEdgeFree(e, ctx, taken));
  if (free.length === 0) return null;
  const woody = ctx.woody;
  if (woody === null) return free[0] ?? null;
  let best: FaceEdge | null = null;
  let bestD = -1;
  for (const e of free) {
    const d = centreDistanceSq(faceCardRect(e, ctx.viewport), woody);
    if (d > bestD) {
      bestD = d;
      best = e;
    }
  }
  return best;
}
