// Buildings_File: footprints, parks, grass and plazas of one Stage, cached beside the street preset.
// Pure and browser-safe: no Node imports, no I/O, no randomness. See design.md, Buildings_File.

import type { Result } from "./errors";
import { ATTRIBUTION } from "./options";
import { ODBL_NOTICE, checkBbox, isValidShortName } from "./preset";
import { makeProjection } from "./projection";
import type { Bbox } from "./types";

/** Local_Plane metres, open ring (last point not repeated), counter-clockwise, 2 decimals. */
export type Ring = readonly (readonly [number, number])[];
export type BuildingEntry = { id: number; ring: Ring; height?: number; levels?: number };
export type AreaEntry = { id: number; ring: Ring };

export type BuildingsFile = {
  shortName: string;
  bbox: Bbox;
  query: string;
  /** osm3s.timestamp_osm_base of the response, if present. There is no fetch time (byte-stable output). */
  osmBase: string | null;
  attribution: string;
  license: string;
  buildings: BuildingEntry[]; // ascending id
  green: AreaEntry[]; // ascending id
  plaza: AreaEntry[]; // ascending id
};

export type BuildingsError = {
  kind: "buildings";
  cause: "unparseable" | "invalid-bbox" | "invalid-short-name" | "invalid-field";
  detail: string; // names the field
};

export type BuildingsMeta = { shortName: string; bbox: Bbox; query: string };

type LatLon = { lat: number; lon: number };
type Kind = "building" | "green" | "plaza";

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function fail(cause: BuildingsError["cause"], detail: string): { ok: false; error: BuildingsError } {
  return { ok: false, error: { kind: "buildings", cause, detail } };
}

function toLatLon(p: unknown): LatLon | undefined {
  if (!isRecord(p)) return undefined;
  const { lat, lon } = p;
  if (typeof lat !== "number" || typeof lon !== "number" || !Number.isFinite(lat) || !Number.isFinite(lon)) {
    return undefined;
  }
  return { lat, lon };
}

/** The way's geometry as lat/lon points, or undefined when it is missing or malformed. */
function readGeometry(e: Record<string, unknown>): LatLon[] | undefined {
  const g = e["geometry"];
  if (!Array.isArray(g)) return undefined;
  const pts: LatLon[] = [];
  for (const raw of g) {
    const p = toLatLon(raw);
    if (!p) return undefined;
    pts.push(p);
  }
  return pts;
}

function classify(tags: Record<string, unknown>): Kind | undefined {
  if (tags["building"] !== undefined) return "building";
  if (tags["leisure"] === "park" || tags["landuse"] === "grass") return "green";
  if (tags["leisure"] === "plaza") return "plaza";
  return undefined;
}

/** "12", "12.5" or "12 m" give metres. Anything else, or a non-positive value, gives undefined. */
function parseHeight(v: unknown): number | undefined {
  if (typeof v !== "string") return undefined;
  const m = /^\s*(\d+(?:\.\d+)?)\s*(?:m)?\s*$/.exec(v);
  if (!m) return undefined;
  const n = Number(m[1]);
  return n > 0 ? n : undefined;
}

/** "4" or "4.5" give levels. Anything else, or a non-positive value, gives undefined. */
function parseLevels(v: unknown): number | undefined {
  if (typeof v !== "string") return undefined;
  const m = /^\s*(\d+(?:\.\d+)?)\s*$/.exec(v);
  if (!m) return undefined;
  const n = Number(m[1]);
  return n > 0 ? n : undefined;
}

function signedArea(ring: readonly (readonly [number, number])[]): number {
  let a = 0;
  for (let i = 0; i < ring.length; i++) {
    const [x1, y1] = ring[i]!;
    const [x2, y2] = ring[(i + 1) % ring.length]!;
    a += x1 * y2 - x2 * y1;
  }
  return a / 2;
}

/** Projects, drops the repeated last point and consecutive duplicates, orients counter-clockwise. */
function toRing(points: readonly LatLon[], project: (lat: number, lon: number) => { x: number; y: number }): Ring | undefined {
  const out: [number, number][] = [];
  for (const p of points.slice(0, -1)) {
    const { x, y } = project(p.lat, p.lon);
    const last = out[out.length - 1];
    if (last && last[0] === x && last[1] === y) continue;
    out.push([x, y]);
  }
  while (out.length > 1 && out[0]![0] === out[out.length - 1]![0] && out[0]![1] === out[out.length - 1]![1]) out.pop();
  if (out.length < 3) return undefined;
  const area = signedArea(out);
  if (area === 0) return undefined;
  return area < 0 ? out.reverse() : out;
}

function centreInside(points: readonly LatLon[], bbox: Bbox): boolean {
  let minLat = Infinity;
  let maxLat = -Infinity;
  let minLon = Infinity;
  let maxLon = -Infinity;
  for (const p of points) {
    minLat = Math.min(minLat, p.lat);
    maxLat = Math.max(maxLat, p.lat);
    minLon = Math.min(minLon, p.lon);
    maxLon = Math.max(maxLon, p.lon);
  }
  const lat = (minLat + maxLat) / 2;
  const lon = (minLon + maxLon) / 2;
  return lat >= bbox.south && lat <= bbox.north && lon >= bbox.west && lon <= bbox.east;
}

function byId<T extends { id: number }>(a: T, b: T): number {
  return a.id - b.id;
}

/**
 * Builds Buildings_File JSON text (two-space indent, trailing newline) from an OSM API `out geom`
 * response. Pure: the same response always gives the same text, whatever the element order.
 * Open ways and relations are skipped on purpose.
 */
export function buildBuildingsJson(
  response: { elements: unknown[]; osm3s?: unknown },
  meta: BuildingsMeta,
): string {
  const { project } = makeProjection(meta.bbox);
  const buildings: BuildingEntry[] = [];
  const green: AreaEntry[] = [];
  const plaza: AreaEntry[] = [];
  const seen = new Set<string>();

  for (const e of response.elements) {
    if (!isRecord(e) || e["type"] !== "way" || typeof e["id"] !== "number") continue;
    const tags = isRecord(e["tags"]) ? e["tags"] : {};
    const kind = classify(tags);
    if (!kind) continue;
    const geom = readGeometry(e);
    if (!geom || geom.length < 4) continue;
    const first = geom[0]!;
    const last = geom[geom.length - 1]!;
    if (first.lat !== last.lat || first.lon !== last.lon) continue;
    if (!centreInside(geom, meta.bbox)) continue;
    const ring = toRing(geom, project);
    if (!ring) continue;
    const key = `${kind}:${e["id"]}`;
    if (seen.has(key)) continue;
    seen.add(key);

    if (kind === "building") {
      const entry: BuildingEntry = { id: e["id"], ring };
      const height = parseHeight(tags["height"]);
      const levels = parseLevels(tags["building:levels"]);
      if (height !== undefined) entry.height = height;
      if (levels !== undefined) entry.levels = levels;
      buildings.push(entry);
    } else {
      (kind === "green" ? green : plaza).push({ id: e["id"], ring });
    }
  }

  buildings.sort(byId);
  green.sort(byId);
  plaza.sort(byId);

  const osm3s = isRecord(response.osm3s) ? response.osm3s : {};
  const base = osm3s["timestamp_osm_base"];
  const file: BuildingsFile = {
    shortName: meta.shortName,
    bbox: {
      south: meta.bbox.south,
      west: meta.bbox.west,
      north: meta.bbox.north,
      east: meta.bbox.east,
    },
    query: meta.query,
    osmBase: typeof base === "string" ? base : null,
    attribution: ATTRIBUTION,
    license: ODBL_NOTICE,
    buildings,
    green,
    plaza,
  };
  return JSON.stringify(file, null, 2) + "\n";
}

function readRing(v: unknown): Ring | undefined {
  if (!Array.isArray(v) || v.length < 3) return undefined;
  const out: [number, number][] = [];
  for (const p of v) {
    if (
      !Array.isArray(p) ||
      p.length !== 2 ||
      typeof p[0] !== "number" ||
      typeof p[1] !== "number" ||
      !Number.isFinite(p[0]) ||
      !Number.isFinite(p[1])
    ) {
      return undefined;
    }
    out.push([p[0], p[1]]);
  }
  return out;
}

function positiveOrUndefined(v: unknown): number | undefined | null {
  if (v === undefined) return undefined;
  return typeof v === "number" && Number.isFinite(v) && v > 0 ? v : null; // null = invalid
}

/** Parses Buildings_File text. Never throws. The detail of an error names the offending field. */
export function parseBuildingsFile(text: string): Result<BuildingsFile, BuildingsError> {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return fail("unparseable", "invalid JSON");
  }
  if (!isRecord(json)) return fail("unparseable", "top level is not an object");

  const bbox = checkBbox(json["bbox"]);
  if (!bbox.ok) return fail("invalid-bbox", bbox.error.detail);
  const shortName = json["shortName"];
  if (!isValidShortName(shortName)) return fail("invalid-short-name", "shortName");

  for (const f of ["query", "attribution", "license"] as const) {
    if (typeof json[f] !== "string") return fail("invalid-field", f);
  }
  const osmBase = json["osmBase"];
  if (osmBase !== null && typeof osmBase !== "string") return fail("invalid-field", "osmBase");

  const buildings: BuildingEntry[] = [];
  const rawBuildings = json["buildings"];
  if (!Array.isArray(rawBuildings)) return fail("invalid-field", "buildings");
  for (let i = 0; i < rawBuildings.length; i++) {
    const b: unknown = rawBuildings[i];
    if (!isRecord(b) || typeof b["id"] !== "number" || !Number.isFinite(b["id"])) {
      return fail("invalid-field", `buildings[${i}].id`);
    }
    const ring = readRing(b["ring"]);
    if (!ring) return fail("invalid-field", `buildings[${i}].ring`);
    const height = positiveOrUndefined(b["height"]);
    if (height === null) return fail("invalid-field", `buildings[${i}].height`);
    const levels = positiveOrUndefined(b["levels"]);
    if (levels === null) return fail("invalid-field", `buildings[${i}].levels`);
    const entry: BuildingEntry = { id: b["id"], ring };
    if (height !== undefined) entry.height = height;
    if (levels !== undefined) entry.levels = levels;
    buildings.push(entry);
  }

  const areas: Record<"green" | "plaza", AreaEntry[]> = { green: [], plaza: [] };
  for (const key of ["green", "plaza"] as const) {
    const raw = json[key];
    if (!Array.isArray(raw)) return fail("invalid-field", key);
    for (let i = 0; i < raw.length; i++) {
      const a: unknown = raw[i];
      if (!isRecord(a) || typeof a["id"] !== "number" || !Number.isFinite(a["id"])) {
        return fail("invalid-field", `${key}[${i}].id`);
      }
      const ring = readRing(a["ring"]);
      if (!ring) return fail("invalid-field", `${key}[${i}].ring`);
      areas[key].push({ id: a["id"], ring });
    }
  }

  return {
    ok: true,
    value: {
      shortName,
      bbox: bbox.value,
      query: json["query"] as string,
      osmBase,
      attribution: json["attribution"] as string,
      license: json["license"] as string,
      buildings,
      green: areas.green,
      plaza: areas.plaza,
    },
  };
}
