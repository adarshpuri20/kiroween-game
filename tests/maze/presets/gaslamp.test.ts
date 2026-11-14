import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { neighbourhoodId } from "../../../maze/neighbourhood-id";
import { ATTRIBUTION } from "../../../maze/options";
import { ODBL_NOTICE, parsePreset } from "../../../maze/preset";
import { readPresetText } from "../../../maze/preset-io";

const PRESET_PATH = resolve(dirname(fileURLToPath(import.meta.url)), "../../../maze/presets/gaslamp.json");

// Smoke tests for the cached real preset. Read-only, no network.
describe("real Gaslamp preset file", () => {
  const raw = readFileSync(PRESET_PATH, "utf8");
  const json = JSON.parse(raw) as Record<string, unknown>;

  it("carries the OSM attribution text (UTF-8 ©)", () => {
    expect(ATTRIBUTION).toBe("© OpenStreetMap contributors");
    expect(json["attribution"]).toBe("© OpenStreetMap contributors");
  });

  it("carries the ODbL notice", () => {
    expect(json["license"]).toBe(ODBL_NOTICE);
    expect(String(json["license"])).toContain("Open Database License (ODbL)");
  });

  it("has Short_Name gaslamp and the expected Bbox values", () => {
    expect(json["shortName"]).toBe("gaslamp");
    expect(json["bbox"]).toEqual({ south: 32.709, west: -117.1637, north: 32.7144, east: -117.1573 });
  });

  it("stores the query text and a fetchTime", () => {
    expect(typeof json["query"]).toBe("string");
    expect(String(json["query"])).toContain("32.70900,-117.16370,32.71440,-117.15730");
    expect(typeof json["fetchTime"]).toBe("string");
  });

  it("has a non-empty elements array", () => {
    expect(Array.isArray(json["elements"])).toBe(true);
    expect((json["elements"] as unknown[]).length).toBeGreaterThan(0);
  });

  it("is read by readPresetText and parsed by parsePreset", () => {
    const text = readPresetText(PRESET_PATH);
    expect(text.ok).toBe(true);
    if (!text.ok) return;
    const parsed = parsePreset(text.value);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.value.shortName).toBe("gaslamp");
    expect(parsed.value.extract.nodes.length).toBeGreaterThan(0);
    expect(parsed.value.extract.ways.length).toBeGreaterThan(0);
  });

  it("gives Neighbourhood_ID gaslamp:32.70900:-117.16370:32.71440:-117.15730", () => {
    const text = readPresetText(PRESET_PATH);
    if (!text.ok) throw new Error("preset unreadable");
    const parsed = parsePreset(text.value);
    if (!parsed.ok) throw new Error("preset invalid");
    expect(neighbourhoodId(parsed.value.shortName, parsed.value.bbox)).toBe(
      "gaslamp:32.70900:-117.16370:32.71440:-117.15730",
    );
  });
});
