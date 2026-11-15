import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildBuildingsJson, parseBuildingsFile } from "../../maze/buildings-file";
import type { BuildingsFile } from "../../maze/buildings-file";
import { ODBL_NOTICE } from "../../maze/preset";

const BBOX = { south: 32.709, west: -117.1637, north: 32.7144, east: -117.1573 };
const META = { shortName: "gaslamp", bbox: BBOX, query: "fixture-query" };
// HAND-WRITTEN fixture, not real OSM data.
const FIXTURE = JSON.parse(
  readFileSync(new URL("../fixtures/overpass-buildings-gaslamp.json", import.meta.url), "utf8"),
) as { elements: unknown[]; osm3s: unknown };

function build(): BuildingsFile {
  const parsed = parseBuildingsFile(buildBuildingsJson(FIXTURE, META));
  if (!parsed.ok) throw new Error(JSON.stringify(parsed.error));
  return parsed.value;
}

function area(ring: readonly (readonly [number, number])[]): number {
  let a = 0;
  for (let i = 0; i < ring.length; i++) {
    const [x1, y1] = ring[i]!;
    const [x2, y2] = ring[(i + 1) % ring.length]!;
    a += x1 * y2 - x2 * y1;
  }
  return a / 2;
}

describe("buildBuildingsJson (hand-written fixture)", () => {
  const file = build();

  it("classifies and filters the fixture ways", () => {
    // Kept: 1001-1004, 1011, 1012 buildings; 1005 park, 1006 grass; 1007 plaza.
    // Skipped: 1008 open, 1009 under 4 points, 1010 outside bbox, node, relation.
    expect(file.buildings.map((b) => b.id)).toEqual([1001, 1002, 1003, 1004, 1011, 1012]);
    expect(file.green.map((g) => g.id)).toEqual([1005, 1006]);
    expect(file.plaza.map((p) => p.id)).toEqual([1007]);
  });

  it("parses height and levels, ignoring non-numeric values", () => {
    const byId = new Map(file.buildings.map((b) => [b.id, b]));
    expect(byId.get(1001)).not.toHaveProperty("height");
    expect(byId.get(1002)?.height).toBe(12.5);
    expect(byId.get(1003)?.levels).toBe(4);
    expect(byId.get(1004)).toMatchObject({ height: 20, levels: 6 });
    expect(byId.get(1011)).not.toHaveProperty("height");
    expect(byId.get(1011)).not.toHaveProperty("levels");
    expect(byId.get(1012)?.height).toBe(9);
  });

  it("a way with building and park tags is a building", () => {
    expect(file.buildings.some((b) => b.id === 1012)).toBe(true);
    expect(file.green.some((g) => g.id === 1012)).toBe(false);
  });

  it("rings are open, counter-clockwise and in local metres", () => {
    for (const e of [...file.buildings, ...file.green, ...file.plaza]) {
      expect(e.ring.length).toBe(4);
      expect(area(e.ring)).toBeGreaterThan(0);
      for (const [x, y] of e.ring) {
        expect(Math.abs(x)).toBeLessThan(400);
        expect(Math.abs(y)).toBeLessThan(400);
        expect(Math.round(x * 100) / 100).toBe(x);
      }
    }
  });

  it("carries attribution, licence and osmBase, and no fetch time", () => {
    expect(file.attribution).toBe("© OpenStreetMap contributors");
    expect(file.license).toBe(ODBL_NOTICE);
    expect(file.osmBase).toBe("2026-11-14T00:00:00Z");
    expect(buildBuildingsJson(FIXTURE, META)).not.toMatch(/fetchTime/);
  });

  it("is byte-identical for the same response in any element order", () => {
    const a = buildBuildingsJson(FIXTURE, META);
    const reversed = { ...FIXTURE, elements: [...FIXTURE.elements].reverse() };
    expect(buildBuildingsJson(reversed, META)).toBe(a);
    expect(a.endsWith("\n")).toBe(true);
  });
});

describe("parseBuildingsFile", () => {
  const good = buildBuildingsJson(FIXTURE, META);

  it("round-trips", () => {
    const parsed = parseBuildingsFile(good);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) expect(JSON.stringify(parsed.value, null, 2) + "\n").toBe(good);
  });

  it("never throws and names the field on bad input", () => {
    expect(parseBuildingsFile("not json")).toMatchObject({ ok: false, error: { cause: "unparseable" } });
    expect(parseBuildingsFile("[]")).toMatchObject({ ok: false, error: { cause: "unparseable" } });
    const obj = JSON.parse(good) as Record<string, unknown>;
    expect(parseBuildingsFile(JSON.stringify({ ...obj, bbox: { south: 1 } }))).toMatchObject({
      ok: false,
      error: { cause: "invalid-bbox" },
    });
    expect(parseBuildingsFile(JSON.stringify({ ...obj, shortName: "Bad Name" }))).toMatchObject({
      ok: false,
      error: { cause: "invalid-short-name" },
    });
    expect(parseBuildingsFile(JSON.stringify({ ...obj, green: 3 }))).toMatchObject({
      ok: false,
      error: { detail: "green" },
    });
    expect(parseBuildingsFile(JSON.stringify({ ...obj, buildings: [{ id: 1, ring: [[0, 0]] }] }))).toMatchObject({
      ok: false,
      error: { detail: "buildings[0].ring" },
    });
  });
});
