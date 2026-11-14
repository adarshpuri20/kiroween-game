import { describe, expect, it } from "vitest";
import {
  ODBL_NOTICE,
  buildPresetJson,
  checkBbox,
  isEmptyResponse,
  isOverpassResponse,
  isValidShortName,
  parsePreset,
} from "../../maze/preset";

const BBOX = { south: 32.709, west: -117.1637, north: 32.7144, east: -117.1573 };

function presetText(overrides: Record<string, unknown> = {}): string {
  return JSON.stringify({
    shortName: "gaslamp",
    bbox: { ...BBOX },
    query: "q",
    fetchTime: "2026-01-01T00:00:00Z",
    elements: [
      { type: "node", id: 1, lat: 32.71, lon: -117.16 },
      { type: "node", id: 2, lat: 32.711, lon: -117.159 },
      { type: "way", id: 10, nodes: [1, 2], tags: { highway: "residential" } },
    ],
    ...overrides,
  });
}

function expectPresetError(text: string, cause: string, detail?: string): void {
  const r = parsePreset(text);
  expect(r.ok).toBe(false);
  if (!r.ok) {
    expect(r.error.kind).toBe("preset");
    expect(r.error.cause).toBe(cause);
    if (detail !== undefined) expect(r.error.detail).toBe(detail);
  }
}

describe("parsePreset", () => {
  it("parses a valid preset", () => {
    const r = parsePreset(presetText());
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.shortName).toBe("gaslamp");
      expect(r.value.bbox).toEqual(BBOX);
      expect(r.value.extract.nodes).toHaveLength(2);
      expect(r.value.extract.ways).toEqual([{ id: 10, nodes: [1, 2], tags: { highway: "residential" } }]);
    }
  });

  it("rejects garbage text and non-object JSON as unparseable", () => {
    expectPresetError("this is not json", "unparseable");
    expectPresetError("", "unparseable");
    expectPresetError("[1,2]", "unparseable");
    expectPresetError("null", "unparseable");
  });

  it.each(["south", "west", "north", "east"])("rejects a missing Bbox value: %s", (field) => {
    const bbox: Record<string, number> = { ...BBOX };
    delete bbox[field];
    expectPresetError(presetText({ bbox }), "invalid-bbox", `bbox.${field}`);
  });

  it("rejects a missing bbox object and non-finite or non-number values", () => {
    const { bbox: _omit, ...rest } = JSON.parse(presetText()) as Record<string, unknown>;
    expectPresetError(JSON.stringify(rest), "invalid-bbox", "bbox");
    expectPresetError(presetText({ bbox: { ...BBOX, east: "1" } }), "invalid-bbox", "bbox.east");
    expectPresetError(presetText({ bbox: { ...BBOX, east: null } }), "invalid-bbox", "bbox.east");
  });

  it("rejects south >= north (equal and reversed)", () => {
    expectPresetError(presetText({ bbox: { ...BBOX, south: BBOX.north } }), "invalid-bbox");
    expectPresetError(presetText({ bbox: { ...BBOX, south: BBOX.north + 1 } }), "invalid-bbox");
  });

  it("rejects west >= east (equal and reversed)", () => {
    expectPresetError(presetText({ bbox: { ...BBOX, west: BBOX.east } }), "invalid-bbox");
    expectPresetError(presetText({ bbox: { ...BBOX, west: BBOX.east + 1 } }), "invalid-bbox");
  });

  it.each([
    ["uppercase", "Gaslamp"],
    ["empty", ""],
    ["33 characters", "a".repeat(33)],
    ["path characters", "../x"],
    ["space", "a b"],
    ["underscore", "a_b"],
    ["number", 5],
  ])("rejects a bad Short_Name: %s", (_n, shortName) => {
    expectPresetError(presetText({ shortName }), "invalid-short-name", "shortName");
  });

  it("rejects a missing Short_Name", () => {
    const o = JSON.parse(presetText()) as Record<string, unknown>;
    delete o["shortName"];
    expectPresetError(JSON.stringify(o), "invalid-short-name");
  });

  it("checks Bbox before Short_Name", () => {
    expectPresetError(presetText({ shortName: "BAD", bbox: { ...BBOX, south: 99 } }), "invalid-bbox");
  });

  it("ignores fetchTime (missing, different or garbage)", () => {
    const a = parsePreset(presetText({ fetchTime: "2020-01-01T00:00:00Z" }));
    const b = parsePreset(presetText({ fetchTime: 12345 }));
    const o = JSON.parse(presetText()) as Record<string, unknown>;
    delete o["fetchTime"];
    const c = parsePreset(JSON.stringify(o));
    expect(a.ok && b.ok && c.ok).toBe(true);
    if (a.ok && b.ok && c.ok) {
      expect(b.value).toEqual(a.value);
      expect(c.value).toEqual(a.value);
    }
  });

  it("accepts a 32-character Short_Name and a Bbox of any size", () => {
    const big = { south: -80, west: -170, north: 80, east: 170 };
    const r = parsePreset(presetText({ shortName: "a".repeat(32), bbox: big }));
    expect(r.ok).toBe(true);
  });

  it("keeps nodes without lat/lon and ignores unknown element types", () => {
    const r = parsePreset(
      presetText({ elements: [{ type: "node", id: 5 }, { type: "relation", id: 9 }, "x", { type: "node", id: 6, lat: "a" }] }),
    );
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.extract.nodes).toEqual([{ id: 5 }, { id: 6 }]);
      expect(r.value.extract.ways).toEqual([]);
    }
  });
});

describe("checkBbox and isValidShortName", () => {
  it("checkBbox returns the Bbox when valid and rejects non-objects", () => {
    expect(checkBbox(BBOX)).toEqual({ ok: true, value: BBOX });
    expect(checkBbox(undefined).ok).toBe(false);
    expect(checkBbox([1, 2, 3, 4]).ok).toBe(false);
    expect(checkBbox({ ...BBOX, north: Number.NaN }).ok).toBe(false);
    expect(checkBbox({ ...BBOX, north: Number.POSITIVE_INFINITY }).ok).toBe(false);
  });

  it("isValidShortName accepts a-z, 0-9 and hyphen, 1 to 32 characters", () => {
    expect(isValidShortName("a")).toBe(true);
    expect(isValidShortName("gas-lamp-2")).toBe(true);
    expect(isValidShortName("a".repeat(32))).toBe(true);
    expect(isValidShortName("a".repeat(33))).toBe(false);
    expect(isValidShortName("")).toBe(false);
    expect(isValidShortName("A")).toBe(false);
    expect(isValidShortName("a/b")).toBe(false);
    expect(isValidShortName("a\n")).toBe(false);
    expect(isValidShortName(undefined)).toBe(false);
  });
});

describe("Overpass response helpers", () => {
  it("isOverpassResponse and isEmptyResponse", () => {
    expect(isOverpassResponse({ elements: [] })).toBe(true);
    expect(isOverpassResponse({ elements: [1] })).toBe(true);
    expect(isOverpassResponse({})).toBe(false);
    expect(isOverpassResponse(null)).toBe(false);
    expect(isOverpassResponse({ elements: "x" })).toBe(false);
    expect(isEmptyResponse({ elements: [] })).toBe(true);
    expect(isEmptyResponse({ elements: [1] })).toBe(false);
  });

  it("buildPresetJson carries attribution, ODbL notice and metadata, and round-trips through parsePreset", () => {
    const text = buildPresetJson(
      { elements: [{ type: "node", id: 1, lat: 32.71, lon: -117.16 }] },
      { shortName: "gaslamp", bbox: BBOX, query: "the query", fetchTime: "2026-01-01T00:00:00Z" },
    );
    expect(text.endsWith("\n")).toBe(true);
    const json = JSON.parse(text) as Record<string, unknown>;
    expect(json["attribution"]).toBe("© OpenStreetMap contributors");
    expect(json["license"]).toBe(ODBL_NOTICE);
    expect(json["query"]).toBe("the query");
    expect(json["fetchTime"]).toBe("2026-01-01T00:00:00Z");
    const r = parsePreset(text);
    expect(r.ok).toBe(true);
  });
});
