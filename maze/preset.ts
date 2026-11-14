import type { PresetError, Result } from "./errors";
import { ATTRIBUTION } from "./options";
import type { Bbox, OsmNode, OsmWay, Preset } from "./types";

export const ODBL_NOTICE =
  "The data is made available under the Open Database License (ODbL). https://opendatacommons.org/licenses/odbl/1-0/";

const SHORT_NAME_PATTERN = /^[a-z0-9-]{1,32}$/;
const BBOX_FIELDS = ["south", "west", "north", "east"] as const;

function presetError(cause: PresetError["cause"], detail: string): { ok: false; error: PresetError } {
  return { ok: false, error: { kind: "preset", cause, detail } };
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** True when the name is 1 to 32 characters from a-z, 0-9 and hyphen. */
export function isValidShortName(name: unknown): name is string {
  return typeof name === "string" && SHORT_NAME_PATTERN.test(name);
}

/**
 * Checks four finite numbers, south < north and west < east. No size limit.
 * The detail names the offending field.
 */
export function checkBbox(bbox: unknown): Result<Bbox, PresetError> {
  if (!isRecord(bbox)) return presetError("invalid-bbox", "bbox");
  for (const f of BBOX_FIELDS) {
    const v = bbox[f];
    if (typeof v !== "number" || !Number.isFinite(v)) return presetError("invalid-bbox", `bbox.${f}`);
  }
  const south = bbox["south"] as number;
  const west = bbox["west"] as number;
  const north = bbox["north"] as number;
  const east = bbox["east"] as number;
  if (south >= north) return presetError("invalid-bbox", "bbox.south must be less than bbox.north");
  if (west >= east) return presetError("invalid-bbox", "bbox.west must be less than bbox.east");
  return { ok: true, value: { south, west, north, east } };
}

function toNode(e: Record<string, unknown>): OsmNode | undefined {
  if (typeof e["id"] !== "number") return undefined;
  const node: OsmNode = { id: e["id"] };
  if (typeof e["lat"] === "number" && Number.isFinite(e["lat"])) node.lat = e["lat"];
  if (typeof e["lon"] === "number" && Number.isFinite(e["lon"])) node.lon = e["lon"];
  return node;
}

function toWay(e: Record<string, unknown>): OsmWay | undefined {
  if (typeof e["id"] !== "number" || !Array.isArray(e["nodes"])) return undefined;
  const nodes = e["nodes"].filter((n): n is number => typeof n === "number");
  const tags: Record<string, string> = {};
  if (isRecord(e["tags"])) {
    for (const [k, v] of Object.entries(e["tags"])) if (typeof v === "string") tags[k] = v;
  }
  return { id: e["id"], nodes, tags };
}

/**
 * Parses Preset_File text. Checks, in order: JSON, Bbox, Short_Name. `fetchTime` is never read.
 * Unknown element types are ignored; a node without finite lat/lon is kept without those fields.
 */
export function parsePreset(text: string): Result<Preset, PresetError> {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return presetError("unparseable", "invalid JSON");
  }
  if (!isRecord(json)) return presetError("unparseable", "top level is not an object");

  const bbox = checkBbox(json["bbox"]);
  if (!bbox.ok) return bbox;

  if (!isValidShortName(json["shortName"])) return presetError("invalid-short-name", "shortName");

  const elements = json["elements"];
  if (!Array.isArray(elements)) return presetError("unparseable", "elements");

  const nodes: OsmNode[] = [];
  const ways: OsmWay[] = [];
  for (const e of elements) {
    if (!isRecord(e)) continue;
    if (e["type"] === "node") {
      const n = toNode(e);
      if (n) nodes.push(n);
    } else if (e["type"] === "way") {
      const w = toWay(e);
      if (w) ways.push(w);
    }
  }
  return { ok: true, value: { shortName: json["shortName"], bbox: bbox.value, extract: { nodes, ways } } };
}

/** True when the response is an object whose `elements` is an array. */
export function isOverpassResponse(response: unknown): response is { elements: unknown[] } {
  return isRecord(response) && Array.isArray(response["elements"]);
}

/** True when the response has an `elements` array with zero entries. */
export function isEmptyResponse(response: unknown): boolean {
  return isOverpassResponse(response) && response.elements.length === 0;
}

export type PresetMeta = { shortName: string; bbox: Bbox; query: string; fetchTime: string };

/** Builds Preset_File JSON text (two-space indent, trailing newline). Pure: the caller supplies fetchTime. */
export function buildPresetJson(response: { elements: unknown[] }, meta: PresetMeta): string {
  const file = {
    shortName: meta.shortName,
    bbox: {
      south: meta.bbox.south,
      west: meta.bbox.west,
      north: meta.bbox.north,
      east: meta.bbox.east,
    },
    query: meta.query,
    fetchTime: meta.fetchTime,
    attribution: ATTRIBUTION,
    license: ODBL_NOTICE,
    elements: response.elements,
  };
  return JSON.stringify(file, null, 2) + "\n";
}
