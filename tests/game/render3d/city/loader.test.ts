import { describe, expect, it } from "vitest";
import { buildBuildingsJson, parseBuildingsFile } from "../../../../maze/buildings-file";
import type { BuildingsFile } from "../../../../maze/buildings-file";
import { loadCityFile, rawHeight, validateCity } from "../../../../game/render3d/city/loader";
import { hash32 } from "../../../../game/render3d/prng";

const BBOX = { south: 32.7, west: -117.17, north: 32.72, east: -117.15 };

function square(x: number, y: number, s: number): [number, number][] {
  return [
    [x, y],
    [x + s, y],
    [x + s, y + s],
    [x, y + s],
  ];
}

function file(over: Partial<BuildingsFile> = {}): BuildingsFile {
  return {
    shortName: "test",
    bbox: BBOX,
    query: "q",
    osmBase: null,
    attribution: "a",
    license: "l",
    buildings: [],
    green: [],
    plaza: [],
    ...over,
  };
}

describe("validateCity", () => {
  it("returns null on a bbox mismatch", () => {
    expect(validateCity(file(), { bbox: { ...BBOX, east: -117.14 }, seed: 0 })).toBeNull();
  });

  it("drops tiny, degenerate and self-intersecting footprints", () => {
    const bowtie: [number, number][] = [
      [0, 0],
      [10, 10],
      [10, 0],
      [0, 10],
    ];
    const city = validateCity(
      file({
        buildings: [
          { id: 1, ring: square(0, 0, 10) },
          { id: 2, ring: square(0, 0, 3) }, // 9 m²
          { id: 3, ring: bowtie },
          { id: 4, ring: [[0, 0], [5, 0], [10, 0]] }, // zero area
          { id: 5, ring: [[0, 0], [0, 0], [4, 4]] }, // 2 distinct vertices
        ],
        green: [{ id: 6, ring: square(0, 0, 2) }, { id: 7, ring: square(0, 0, 20) }],
        plaza: [{ id: 8, ring: square(0, 0, 20) }],
      }),
      { bbox: BBOX, seed: 0 },
    );
    expect(city?.buildings.map((b) => b.id)).toEqual([1]);
    expect(city?.green).toHaveLength(1);
    expect(city?.plaza).toHaveLength(1);
  });

  it("uses height, then levels x 3.5, then a seeded 12 to 36", () => {
    const city = validateCity(
      file({
        buildings: [
          { id: 1, ring: square(0, 0, 10), height: 22, levels: 4 },
          { id: 2, ring: square(20, 0, 10), levels: 4 },
          { id: 3, ring: square(40, 0, 10) },
        ],
      }),
      { bbox: BBOX, seed: 7 },
    );
    const h = city?.buildings.map((b) => b.height);
    expect(h?.[0]).toBe(22);
    expect(h?.[1]).toBe(14);
    expect(h?.[2]).toBe(12 + (hash32(7, 2) % 25));
  });

  it("keeps seeded heights in 12..36 and stable across runs", () => {
    for (let i = 0; i < 200; i++) {
      const v = rawHeight({}, 3, i);
      expect(v).toBeGreaterThanOrEqual(12);
      expect(v).toBeLessThanOrEqual(36);
      expect(rawHeight({}, 3, i)).toBe(v);
    }
  });

  it("is deterministic for the same file and seed", () => {
    const f = file({ buildings: [{ id: 1, ring: square(0, 0, 10) }, { id: 2, ring: square(20, 0, 10) }] });
    expect(validateCity(f, { bbox: BBOX, seed: 5 })).toEqual(validateCity(f, { bbox: BBOX, seed: 5 }));
  });
});

describe("loadCityFile", () => {
  const text = buildBuildingsJson(
    {
      elements: [
        {
          type: "way",
          id: 1,
          tags: { building: "yes" },
          geometry: [
            { lat: 32.71, lon: -117.16 },
            { lat: 32.71, lon: -117.1598 },
            { lat: 32.7102, lon: -117.1598 },
            { lat: 32.71, lon: -117.16 },
          ],
        },
      ],
    },
    { shortName: "test", bbox: BBOX, query: "q" },
  );

  it("returns the parsed file for a good response", async () => {
    const got = await loadCityFile("test", { urlFor: () => "/x.json", fetchText: () => Promise.resolve(text) });
    const parsed = parseBuildingsFile(text);
    expect(parsed.ok).toBe(true);
    expect(got).toEqual(parsed.ok ? parsed.value : null);
  });

  it("returns null with no request when the Stage has no URL", async () => {
    let calls = 0;
    const got = await loadCityFile("none", {
      urlFor: () => undefined,
      fetchText: () => {
        calls++;
        return Promise.resolve(text);
      },
    });
    expect(got).toBeNull();
    expect(calls).toBe(0);
  });

  it("returns null on a failed request or bad text, and never rejects", async () => {
    expect(await loadCityFile("t", { urlFor: () => "/x", fetchText: () => Promise.reject(new Error("net")) })).toBeNull();
    expect(await loadCityFile("t", { urlFor: () => "/x", fetchText: () => Promise.resolve("{bad") })).toBeNull();
    expect(await loadCityFile("t")).toBeNull(); // default deps: no URL, no request
  });
});
