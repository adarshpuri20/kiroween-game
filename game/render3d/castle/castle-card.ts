// Castle card: the painterly-neon key art (assets-src/theme/castle_1902.png) as a small HTML image over the stage
// (characters-feel-world task 2.10, Requirement 33.3). It is DOM, not WebGL, so it adds no draw call at any tier.
// Fallback: when the file does not exist (the glob has no entry, so no request is made) or the image fails to load,
// no card is shown and the code-built castle stands alone. Nothing is logged either way.

import { CASTLE_CARD_BOX } from "../../render/layout";

// Visibility: the card follows the castle (hidden while the castle is idle or off, shown with it during play). The spec
// (Requirement 33.3) names no position or moment; this is an open point for Forest. Position: castleCardRect.

const CARD_GLOB: Record<string, unknown> = import.meta.glob("../../../assets-src/theme/castle_1902.png", {
  query: "?url", import: "default", eager: true,
});

/** Pure: the card URL from glob results, or null when the file is missing or the value is not a string. */
export function castleCardUrlFromGlob(found: Readonly<Record<string, unknown>>): string | null {
  for (const path of Object.keys(found).sort()) {
    const url = found[path];
    if (typeof url === "string" && url.length > 0) return url;
  }
  return null;
}

export const CASTLE_CARD_URL: string | null = castleCardUrlFromGlob(CARD_GLOB);

export const CASTLE_CARD_ID = "castle-card";
/** Highest card opacity; the art stays a quiet backdrop to the play field. */
export const CASTLE_CARD_MAX_OPACITY = 0.85;

export type CastleCard = {
  element: HTMLElement;
  /** Follows the castle opacity (0 idle, 1 active); the card is hidden at 0. */
  setOpacity(castleOpacity: number): void;
  dispose(): void;
};

type ImageLike = { src: string; alt: string; onerror: (() => void) | null; style: { cssText: string; opacity: string } };

/** Pure: card opacity for a castle opacity, clamped to 0..CASTLE_CARD_MAX_OPACITY. */
export function cardOpacity(castleOpacity: number): number {
  if (!(castleOpacity > 0)) return 0;
  return Math.min(CASTLE_CARD_MAX_OPACITY, castleOpacity * CASTLE_CARD_MAX_OPACITY);
}

/**
 * Mounts the card in `parent`. Returns null (no card) when `doc`, `parent` or `url` is missing. If the image later
 * fails to load, the element removes itself, quietly.
 */
export function createCastleCard(
  doc: Document | undefined, parent: HTMLElement | null | undefined, url: string | null = CASTLE_CARD_URL,
): CastleCard | null {
  if (!doc || !parent || !url) return null;
  try {
    const img = doc.createElement("img") as unknown as ImageLike & HTMLImageElement;
    img.id = CASTLE_CARD_ID;
    img.alt = "";
    img.setAttribute("aria-hidden", "true");
    const b = CASTLE_CARD_BOX;
    img.style.cssText =
      `position:absolute;top:${b.top}px;left:${b.left}px;width:${b.widthShare * 100}%;min-width:${b.minSide}px;` +
      `max-width:${b.maxSide}px;aspect-ratio:1;object-fit:cover;` +
      "pointer-events:none;border:2px solid #0a0618;border-radius:6px;opacity:0;transition:opacity 0.3s ease;z-index:2;";
    img.onerror = () => img.remove();
    img.src = url;
    parent.appendChild(img);
    return {
      element: img,
      setOpacity: (o) => { img.style.opacity = String(cardOpacity(o)); },
      dispose: () => img.remove(),
    };
  } catch {
    return null;
  }
}
