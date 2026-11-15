// Building query and write step of the Overpass fetch (visual-city-shape, Requirement 1).
// The HTTP request itself is injected (`request`), so this module has no network code of its own.

import { buildBuildingsJson, parseBuildingsFile } from "../buildings-file";
import { isOverpassResponse } from "../preset";
import type { Bbox } from "../types";
import type { FetchArgs } from "./fetch-args";
import type { FetchDeps, Fetched } from "./fetch-preset";

export type RequestFn = (args: FetchArgs, query: string, deps: FetchDeps) => Promise<Fetched>;

function formatCoord(v: number): string {
  const s = v.toFixed(5);
  return Number(s) === v ? s : v.toFixed(10);
}

/** Overpass query for buildings, parks, grass and plazas, with geometry and tags in one response. */
export function buildBuildingsQuery(bbox: Bbox): string {
  const b = `${formatCoord(bbox.south)},${formatCoord(bbox.west)},${formatCoord(bbox.north)},${formatCoord(bbox.east)}`;
  return [
    "[out:json][timeout:60];",
    "(",
    `  way["building"](${b});`,
    `  way["leisure"="park"](${b});`,
    `  way["landuse"="grass"](${b});`,
    `  way["leisure"="plaza"](${b});`,
    ");",
    "out geom;",
  ].join("\n");
}

export function buildingsOutputPath(shortName: string): string {
  return `maze/presets/${shortName}.buildings.json`;
}

/**
 * Fetches and writes only `maze/presets/<id>.buildings.json`. Returns the exit code.
 * On any failure it prints one stderr line and neither writes nor renames anything.
 */
export async function runFetchBuildings(args: FetchArgs, deps: FetchDeps, request: RequestFn): Promise<number> {
  const query = buildBuildingsQuery(args.bbox);
  const fetched = await request(args, query, deps);
  if (!fetched.ok) {
    deps.stderr(`buildings: ${fetched.reason}`);
    return 1;
  }
  if (!isOverpassResponse(fetched.response)) {
    deps.stderr("buildings: invalid response");
    return 1;
  }
  if (fetched.response.elements.length === 0) {
    deps.stderr("buildings: no data was returned");
    return 1;
  }

  const text = buildBuildingsJson(fetched.response, { shortName: args.shortName, bbox: args.bbox, query });
  const parsed = parseBuildingsFile(text);
  if (!parsed.ok) {
    deps.stderr(`buildings: invalid output (${parsed.error.detail})`);
    return 1;
  }
  const usable = parsed.value.buildings.length + parsed.value.green.length + parsed.value.plaza.length;
  if (usable === 0) {
    deps.stderr("buildings: no usable buildings or areas in the response");
    return 1;
  }

  const target = buildingsOutputPath(args.shortName);
  try {
    deps.mkdir("maze/presets");
    deps.writeFile(`${target}.tmp`, text);
    deps.rename(`${target}.tmp`, target);
  } catch (e) {
    deps.stderr(`could not write ${target} (${e instanceof Error ? e.message : String(e)})`);
    return 1;
  }
  return 0;
}
