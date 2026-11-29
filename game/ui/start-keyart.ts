// Start-screen key art (characters-feel-world task 5.8, Requirement 33.1 and 33.3): the painterly-neon image
// (web copy game/assets/start-keyart.webp of assets-src/theme/start-keyart_1904.png) as a 2D CSS layer behind the start panel. It is DOM and CSS only, so it adds no
// draw call at any tier. The 3D board stays visible around the panel exactly as before (the art does not cover it).
// Fallback: when the file does not exist (the glob has no entry, so no request is made) or fails to load, the panel
// gets no class and shows as it did before. Nothing is logged either way. The darkening scrim that keeps text at
// 4.5:1 or better is part of the CSS rule (styles.css, `.panel.has-keyart`); START_KEYART_SCRIM_ALPHA must match it.

// Only the compressed web copy (game/assets/start-keyart.webp, under 300,000 bytes) is globbed, so Vite never emits
// the 1.78 MB source PNG in assets-src/ into dist.
const ART_GLOB: Record<string, unknown> = import.meta.glob("../assets/start-keyart.webp", {
  query: "?url", import: "default", eager: true,
});

/**
 * Pure: the art URL from glob results, or null when no entry is a non-empty string. Takes one glob result or an
 * ordered list of them (preferred first); the first usable string URL wins. Within one result, paths are sorted.
 */
export function keyArtUrlFromGlob(
  found: Readonly<Record<string, unknown>> | ReadonlyArray<Readonly<Record<string, unknown>>>,
): string | null {
  const candidates = Array.isArray(found) ? found : [found as Readonly<Record<string, unknown>>];
  for (const one of candidates) {
    for (const path of Object.keys(one).sort()) {
      const url = one[path];
      if (typeof url === "string" && url.length > 0) return url;
    }
  }
  return null;
}

export const START_KEYART_URL: string | null = keyArtUrlFromGlob([ART_GLOB]);
export const START_KEYART_CLASS = "has-keyart";
/** Alpha of the dark scrim drawn over the art behind the panel text (same number as in styles.css). */
export const START_KEYART_SCRIM_ALPHA = 0.78;
/** The scrim colour (RGB) in styles.css. */
export const START_KEYART_SCRIM_RGB = [10, 6, 24] as const;

/** The part of `HTMLImageElement` the loader uses (handlers typed loosely so the real element fits). */
export type KeyArtImage = { onload: ((ev: never) => unknown) | null; onerror: ((ev: never) => unknown) | null; src: string };
export type KeyArtPanel = {
  classList: { add(name: string): unknown };
  style: { setProperty(name: string, value: string): unknown };
};

/**
 * Preloads the art and, only after it has loaded, sets `--start-keyart` and the `has-keyart` class on the panel.
 * Returns false when nothing was started (no panel, no url, or the image could not be created). Never throws.
 */
export function loadStartKeyArt(
  panel: KeyArtPanel | null | undefined,
  makeImage: () => KeyArtImage,
  url: string | null = START_KEYART_URL,
): boolean {
  if (!panel || !url) return false;
  try {
    const img = makeImage();
    img.onload = () => {
      panel.style.setProperty("--start-keyart", `url("${url}")`);
      panel.classList.add(START_KEYART_CLASS);
    };
    img.onerror = () => undefined;
    img.src = url;
    return true;
  } catch {
    return false;
  }
}
