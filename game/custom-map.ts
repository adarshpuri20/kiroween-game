// "Your own neighbourhood": the player pastes a coordinate and the game downloads that square of OpenStreetMap
// in the browser, then plays it like a built-in Stage. Added 2026-12-01 at Forest's request: before this, a new
// map needed the `fetch:preset` and `names:export` scripts and a rebuild.
//
// Data comes from the OpenStreetMap API `map` call (one request: streets, buildings, parks and plazas for a small
// box, with CORS). Everything after the download reuses the same pure code as the scripts: `buildPresetJson`,
// `extractNames`, `buildBuildingsJson`, then the normal Stage path (`resolveStage`, `buildStageMaze`). The network
// call is injected (`fetchText`), so this module has no global access and is tested without a network.
import { buildBuildingsJson, parseBuildingsFile, type BuildingsFile } from "../maze/buildings-file";
import { extractNames } from "../maze/names-extract";
import { buildPresetJson, parsePreset } from "../maze/preset";
import type { Bbox } from "../maze/types";
import { buildStageMaze, resolveStage, type StageEntry } from "./stages";

/** Side of the square fetched first, in metres (the built-in Stages are 600 m), and the larger retry. */
export const CUSTOM_SIZES_M = [600, 1100] as const;
/** Metres per degree of latitude (and of longitude at the equator). */
const M_PER_DEG = 111_320;
export const OSM_MAP_URL = "https://api.openstreetmap.org/api/0.6/map.json";

export type LatLon = { lat: number; lon: number };
export type CustomStage = { entry: StageEntry; shortName: string; stageId: string; city: BuildingsFile | null; sizeM: number };
export type CustomResult = { ok: true; value: CustomStage } | { ok: false; message: string };
export type FetchText = (url: string) => Promise<{ ok: boolean; status: number; text: string }>;

export const HOW_TO = "Paste coordinates like 51.5136, -0.1340. In Google Maps, right-click a street and click the numbers to copy them.";

/**
 * The first two numbers in the text as latitude and longitude: "51.5136, -0.1340", "51.5136 -0.1340", or a Google
 * Maps link with "@51.5136,-0.1340,17z" in it. Null when there are not two numbers in range.
 */
export function parseLatLon(text: string): LatLon | null {
  const at = /@(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/.exec(text);
  const pair = at ?? /(-?\d+(?:\.\d+)?)\s*[,;\s]\s*(-?\d+(?:\.\d+)?)/.exec(text);
  if (!pair) return null;
  const lat = Number(pair[1]);
  const lon = Number(pair[2]);
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 85 || Math.abs(lon) > 180) return null;
  return { lat, lon };
}

const round5 = (v: number): number => Math.round(v * 1e5) / 1e5;

/** A square of `sizeM` metres centred on the point, rounded to 5 decimals (about a metre). */
export function bboxAround(p: LatLon, sizeM: number): Bbox {
  const dLat = sizeM / 2 / M_PER_DEG;
  const dLon = sizeM / 2 / (M_PER_DEG * Math.cos((p.lat * Math.PI) / 180));
  return { south: round5(p.lat - dLat), west: round5(p.lon - dLon), north: round5(p.lat + dLat), east: round5(p.lon + dLon) };
}

/** Short_Name for a custom Stage: [a-z0-9-], at most 32 characters, the same for the same point and size. */
export function customShortName(p: LatLon, sizeM: number): string {
  const part = (v: number, pos: string, neg: string) => `${Math.round(Math.abs(v) * 1e4)}${v < 0 ? neg : pos}`;
  return `my-${part(p.lat, "n", "s")}-${part(p.lon, "e", "w")}-${sizeM}`;
}

export function customDisplayName(p: LatLon): string {
  return `Your spot (${p.lat.toFixed(4)}, ${p.lon.toFixed(4)})`;
}

export function mapUrl(b: Bbox): string {
  return `${OSM_MAP_URL}?bbox=${b.west},${b.south},${b.east},${b.north}`;
}

type El = { type?: unknown; id?: unknown; lat?: unknown; lon?: unknown; nodes?: unknown; tags?: unknown };

/**
 * Splits an OSM API response: the street extract the preset parser expects (highway ways and their nodes, the same
 * shape the `fetch:preset` script stores), and every way with its `geometry` filled in from the nodes, which is the
 * shape the building file builder reads.
 */
export function splitOsm(elements: readonly unknown[]): { streets: unknown[]; withGeometry: unknown[] } {
  const nodes = new Map<number, { lat: number; lon: number }>();
  const ways: El[] = [];
  for (const raw of elements) {
    const e = raw as El;
    if (e.type === "node" && typeof e.id === "number" && typeof e.lat === "number" && typeof e.lon === "number") {
      nodes.set(e.id, { lat: e.lat, lon: e.lon });
    } else if (e.type === "way" && typeof e.id === "number" && Array.isArray(e.nodes)) {
      ways.push(e);
    }
  }
  const streets: unknown[] = [];
  const used = new Set<number>();
  const withGeometry: unknown[] = [];
  for (const w of ways) {
    const ids = (w.nodes as unknown[]).filter((n): n is number => typeof n === "number");
    const tags = typeof w.tags === "object" && w.tags !== null ? w.tags as Record<string, unknown> : {};
    if (typeof tags["highway"] === "string") {
      streets.push({ type: "way", id: w.id, nodes: ids, tags });
      for (const n of ids) used.add(n);
    }
    const geometry = ids.map((n) => nodes.get(n)).filter((g): g is { lat: number; lon: number } => g !== undefined);
    withGeometry.push({ type: "way", id: w.id, tags, geometry });
  }
  for (const id of [...used].sort((a, b) => a - b)) {
    const n = nodes.get(id);
    if (n) streets.push({ type: "node", id, lat: n.lat, lon: n.lon });
  }
  return { streets, withGeometry };
}

/** Builds the Stage from a downloaded response. Pure. A message instead when the area cannot be played. */
export function stageFromOsm(elements: readonly unknown[], p: LatLon, sizeM: number): CustomResult & { tooSmall?: boolean } {
  const bbox = bboxAround(p, sizeM);
  const shortName = customShortName(p, sizeM);
  const { streets, withGeometry } = splitOsm(elements);
  if (streets.length === 0) return { ok: false, message: "OpenStreetMap has no streets there", tooSmall: true };
  const presetText = buildPresetJson({ elements: streets }, { shortName, bbox, query: mapUrl(bbox), fetchTime: "in-browser" });
  const parsed = parsePreset(presetText);
  if (!parsed.ok) return { ok: false, message: "The map data for that spot could not be read." };
  const namesText = JSON.stringify(extractNames(parsed.value));
  const entry: StageEntry = { displayName: customDisplayName(p), loadPresetText: () => presetText, loadNamesText: () => namesText };
  const resolved = resolveStage(entry);
  if (!resolved.ok) return { ok: false, message: resolved.error.message };
  const built = buildStageMaze(resolved.value.preset);
  if (!built.ok) return { ok: false, message: built.error.message, tooSmall: /too small/.test(built.error.message) };
  const buildings = parseBuildingsFile(buildBuildingsJson({ elements: withGeometry }, { shortName, bbox, query: mapUrl(bbox) }));
  return {
    ok: true,
    value: { entry, shortName, stageId: resolved.value.stageId, city: buildings.ok ? buildings.value : null, sizeM },
  };
}

/** "32.7753° N, 117.1526° E": where the game looked, so a missing minus sign shows. */
export function placeText(p: LatLon): string {
  return `${Math.abs(p.lat).toFixed(4)}° ${p.lat < 0 ? "S" : "N"}, ${Math.abs(p.lon).toFixed(4)}° ${p.lon < 0 ? "W" : "E"}`;
}

/**
 * Message when no maze fits at a point. Says where the game looked, and for an east longitude points out the
 * minus sign the Americas need (typing "32.7753, 117.1526" for San Diego lands in eastern China).
 */
export function noMazeMessage(p: LatLon, reason: string): string {
  const hint = p.lon > 0
    ? ` If you meant the Americas, the second number needs a minus: ${p.lat.toFixed(4)}, ${(-p.lon).toFixed(4)}.`
    : " Try a spot with more streets.";
  return `No maze at ${placeText(p)}: ${reason}.${hint}`;
}

/** Plain message for a failed download. */
function downloadMessage(status: number): string {
  if (status === 400 || status === 509) return "That area has too much map data. Try a spot a little away from the centre.";
  if (status === 0) return "Could not reach OpenStreetMap. Check the connection and try again.";
  return `OpenStreetMap did not answer (HTTP ${status}). Try again in a moment.`;
}

/**
 * Downloads and builds the Stage around `p`: 600 m first, 1,100 m when 600 m is too small for a maze.
 * Never throws.
 */
export async function loadCustomStage(p: LatLon, fetchText: FetchText): Promise<CustomResult> {
  let last: CustomResult = { ok: false, message: "Could not build a maze there." };
  for (const sizeM of CUSTOM_SIZES_M) {
    let res: { ok: boolean; status: number; text: string };
    try {
      res = await fetchText(mapUrl(bboxAround(p, sizeM)));
    } catch {
      return { ok: false, message: downloadMessage(0) };
    }
    if (!res.ok) return { ok: false, message: downloadMessage(res.status) };
    let elements: unknown[];
    try {
      const json = JSON.parse(res.text) as { elements?: unknown };
      elements = Array.isArray(json.elements) ? json.elements : [];
    } catch {
      return { ok: false, message: "OpenStreetMap sent data that could not be read. Try again." };
    }
    const built = stageFromOsm(elements, p, sizeM);
    if (built.ok || !built.tooSmall) return built.ok ? built : { ok: false, message: built.message };
    const reason = built.message.replace(/^Could not build the maze: /, "");
    last = { ok: false, message: noMazeMessage(p, `${reason} within ${sizeM.toLocaleString("en-US")} m`) };
  }
  return last;
}
