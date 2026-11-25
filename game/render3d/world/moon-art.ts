// Painterly-neon moon art (characters-feel-world tasks 5.9 and 17.3, Requirements 33.1 and 33.3): the image
// assets-src/theme/moon_1903_alpha.png is the map of the camera-facing moon billboard (moon-billboard.ts). Until the
// image has loaded, and for good when it is missing or fails, the code-built crater sphere of task 5.3 stays visible.
// Fallback: when the file is missing (the glob has no entry, so no request is made) or fails to load, nothing changes.
// Nothing is logged either way; the loader never throws.
import type { Mesh } from "three";
import { MOON_ART_DISC, showMoonArt } from "./moon-billboard";

export { MOON_ART_DISC };

const ART_GLOB: Record<string, unknown> = import.meta.glob("../../../assets-src/theme/moon_1903_alpha.png", {
  query: "?url", import: "default", eager: true,
});

/** Pure: the art URL from glob results, or null when the file is missing or the value is not a string. */
export function moonArtUrlFromGlob(found: Readonly<Record<string, unknown>>): string | null {
  for (const path of Object.keys(found).sort()) {
    const url = found[path];
    if (typeof url === "string" && url.length > 0) return url;
  }
  return null;
}

export const MOON_ART_URL: string | null = moonArtUrlFromGlob(ART_GLOB);

/** The part of `HTMLImageElement` the loader uses (handlers typed loosely so the real element fits). */
export type MoonArtImage = { onload: ((ev: never) => unknown) | null; onerror: ((ev: never) => unknown) | null; src: string };

/**
 * Preloads the art and, only after it has loaded, shows the billboard and hides the sphere. Returns false when nothing
 * was started (no url, or no image could be created, as in a Node test). Never throws, never logs.
 */
export function loadMoonArt(
  sphere: Mesh,
  billboard: Mesh,
  makeImage: () => MoonArtImage = () => new Image(),
  url: string | null = MOON_ART_URL,
): boolean {
  if (!url) return false;
  try {
    const img = makeImage();
    img.onload = () => {
      try { showMoonArt(billboard, sphere, img); } catch { /* keep the code-built moon */ }
    };
    img.onerror = () => undefined;
    img.src = url;
    return true;
  } catch {
    return false;
  }
}
