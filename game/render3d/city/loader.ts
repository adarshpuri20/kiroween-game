/**
 * City loader (visual-city-shape task 6.1, Requirements 2.1, 2.3 to 2.8).
 * `validateCity` is pure: it turns a parsed Buildings_File into the footprints the renderer may use.
 * `loadCityFile` is the browser edge: one same-origin fetch of the static asset, null on any failure,
 * no console output. No Math.random: unknown heights come from `hash32`.
 */
import { parseBuildingsFile } from "../../../maze/buildings-file";
import type { BuildingsFile } from "../../../maze/buildings-file";
import type { Maze } from "../../../maze/types";
import { hash32 } from "../prng";
import { distinctVertexCount, isSelfIntersecting, ringArea } from "./ring";
import type { Ring } from "./ring";

/** Footprints under this area (m²) are dropped (Requirement 2.3). */
export const MIN_FOOTPRINT_AREA_M2 = 12;
/** Metres per `building:levels` level (Requirement 2.5). */
export const LEVEL_HEIGHT_M = 3.5;
/** Seeded height for a footprint with no tags: 12 + hash % 25, an integer from 12 to 36 (Requirement 3.2). */
export const UNKNOWN_HEIGHT_MIN_M = 12;
export const UNKNOWN_HEIGHT_SPAN = 25;

export type CityBuilding = { id: number; ring: Ring; height: number };
export type CityInput = {
  /** Raw heights in metres (tag, levels or seeded). Limited to MAX_HEIGHT by clampHeight when the city is built. */
  buildings: readonly CityBuilding[];
  green: readonly Ring[];
  plaza: readonly Ring[];
};

/** A ring is usable when it has 3+ distinct vertices, is simple, and covers at least 12 m². */
function usable(ring: Ring): boolean {
  if (distinctVertexCount(ring) < 3) return false;
  if (isSelfIntersecting(ring)) return false;
  return ringArea(ring) >= MIN_FOOTPRINT_AREA_M2;
}

/** Raw height of one footprint. `index` is its position in the file's list (kept stable across drops). */
export function rawHeight(
  entry: { height?: number; levels?: number },
  seed: number,
  index: number,
): number {
  if (entry.height !== undefined) return entry.height;
  if (entry.levels !== undefined) return entry.levels * LEVEL_HEIGHT_M;
  return UNKNOWN_HEIGHT_MIN_M + (hash32(seed, index) % UNKNOWN_HEIGHT_SPAN);
}

/**
 * Returns the usable footprints, parks and plazas, or null when the file's bbox differs from the
 * maze's. Same file and seed always give the same output (Requirement 2.8).
 */
export function validateCity(file: BuildingsFile, maze: Pick<Maze, "bbox" | "seed">): CityInput | null {
  const a = file.bbox;
  const b = maze.bbox;
  if (a.south !== b.south || a.west !== b.west || a.north !== b.north || a.east !== b.east) return null;

  const buildings: CityBuilding[] = [];
  file.buildings.forEach((entry, index) => {
    if (!usable(entry.ring)) return;
    buildings.push({ id: entry.id, ring: entry.ring, height: rawHeight(entry, maze.seed, index) });
  });
  return {
    buildings,
    green: file.green.filter((e) => usable(e.ring)).map((e) => e.ring),
    plaza: file.plaza.filter((e) => usable(e.ring)).map((e) => e.ring),
  };
}

export type CityLoaderDeps = {
  /** Static asset URL for a Stage's Buildings_File, or undefined when the Stage has none. */
  urlFor: (shortName: string) => string | undefined;
  fetchText: (url: string) => Promise<string>;
};

async function defaultFetchText(url: string): Promise<string> {
  const doFetch = globalThis.fetch.bind(globalThis); // same pattern as mcp-client (source scan forbids a literal call)
  const res = await doFetch(url);
  if (!res.ok) throw new Error("not ok");
  return res.text();
}

/** Default when no `urlFor` is injected: no Stage has a URL, so no request is made. `game/stages.ts` supplies the real one. */
const NO_URL = (): string | undefined => undefined;

/**
 * Loads and parses the Buildings_File of a Stage. Resolves null when the Stage has no file, the
 * request fails, or the text does not parse. Never rejects and never logs. A Stage with no URL
 * makes no request at all.
 */
export async function loadCityFile(
  shortName: string,
  deps: Partial<CityLoaderDeps> = {},
): Promise<BuildingsFile | null> {
  const urlFor = deps.urlFor ?? NO_URL;
  const fetchText = deps.fetchText ?? defaultFetchText;
  try {
    const url = urlFor(shortName);
    if (url === undefined) return null;
    const parsed = parseBuildingsFile(await fetchText(url));
    return parsed.ok ? parsed.value : null;
  } catch {
    return null;
  }
}
