import fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { Corridor, Maze, OsmWay } from "../../../maze/types";
import {
  allTargetsReachable,
  deadEnds,
  degrees,
  distanceMm,
  floydWarshallMm,
  haversineMetres,
  isConnected,
  mm,
  reachableFrom,
  wayIsKept,
} from "./maze-checks";
import { KEPT_HIGHWAYS } from "./synthetic-tags";
import { SYNTHETIC_BBOX, syntheticExtractArb, syntheticPresetArb, syntheticSampleArb } from "./synthetic-extract";

const SAMPLE_COUNT = 300;
const SEED = 20260113;

const samples = fc.sample(syntheticSampleArb, { numRuns: SAMPLE_COUNT, seed: SEED });
const allWays: OsmWay[] = samples.flatMap((s) => s.extract.ways);

function hasCoords(n: { lat?: number; lon?: number }): n is { lat: number; lon: number } {
  return Number.isFinite(n.lat) && Number.isFinite(n.lon);
}

function outsideBbox(n: { lat: number; lon: number }): boolean {
  const b = SYNTHETIC_BBOX;
  return n.lat < b.south || n.lat > b.north || n.lon < b.west || n.lon > b.east;
}

describe("Synthetic_Extract_Arbitrary coverage (Requirement 14)", () => {
  it("is deterministic for a fixed seed (14.8)", () => {
    const again = fc.sample(syntheticSampleArb, { numRuns: 20, seed: SEED });
    expect(JSON.stringify(again)).toBe(JSON.stringify(samples.slice(0, 20)));
  });

  it("exposes extract-only and preset arbitraries", () => {
    const [extract] = fc.sample(syntheticExtractArb, { numRuns: 1, seed: SEED });
    expect(extract!.nodes.length).toBeGreaterThan(0);
    const [preset] = fc.sample(syntheticPresetArb, { numRuns: 1, seed: SEED });
    expect(preset!.shortName).toBe("synthetic");
    expect(preset!.bbox).toEqual(SYNTHETIC_BBOX);
  });

  it("removes grid segments at random (14.1)", () => {
    const withRemoval = samples.filter((s) => {
      const { gridWidth: w, gridHeight: h } = s.meta;
      const full = h * (w - 1) + w * (h - 1);
      const gridWays =
        s.extract.ways.length - s.meta.spurs.length - s.meta.nearDuplicateWayIds.length - s.meta.crossingWayIds.length;
      return gridWays < full;
    });
    expect(withRemoval.length).toBeGreaterThan(0);
  });

  it("generates spurs under, at and over the 40 m threshold (14.2)", () => {
    const spurs = samples.flatMap((s) => s.meta.spurs);
    expect(spurs.some((s) => s.group === "under" && s.lengthM < 40)).toBe(true);
    expect(spurs.some((s) => s.group === "at" && s.lengthM === 40)).toBe(true);
    expect(spurs.some((s) => s.group === "over" && s.lengthM > 40)).toBe(true);
  });

  it("generates near-duplicate nodes closer than the 8 m merge distance (14.3)", () => {
    let found = false;
    for (const s of samples) {
      if (s.meta.nearDuplicateWayIds.length === 0) continue;
      const good = s.extract.nodes.filter(hasCoords);
      for (let i = 0; i < good.length && !found; i++) {
        for (let j = i + 1; j < good.length; j++) {
          const a = good[i]!;
          const b = good[j]!;
          const d = haversineMetres(a.lat!, a.lon!, b.lat!, b.lon!);
          if (d > 0 && d < 8) {
            found = true;
            break;
          }
        }
      }
      if (found) break;
    }
    expect(found).toBe(true);
  });

  it("generates named and unnamed service ways (14.4)", () => {
    const service = allWays.filter((w) => w.tags.highway === "service");
    expect(service.some((w) => (w.tags.name ?? "") !== "")).toBe(true);
    expect(service.some((w) => w.tags.name === undefined)).toBe(true);
    expect(service.some((w) => w.tags.name === "")).toBe(true);
  });

  it("generates access=private and access=no ways (14.5)", () => {
    expect(allWays.some((w) => w.tags.access === "private")).toBe(true);
    expect(allWays.some((w) => w.tags.access === "no")).toBe(true);
  });

  it("generates area=yes ways (14.6)", () => {
    expect(allWays.some((w) => w.tags.area === "yes")).toBe(true);
  });

  it("generates ways that cross the Bbox edge (14.7)", () => {
    const crossing = samples.some((s) => {
      const byId = new Map(s.extract.nodes.map((n) => [n.id, n]));
      return s.extract.ways.some((w) => {
        const pts = w.nodes.map((id) => byId.get(id)).filter((n) => n !== undefined && hasCoords(n));
        const outs = pts.filter((n) => outsideBbox(n as { lat: number; lon: number }));
        return outs.length > 0 && outs.length < pts.length;
      });
    });
    expect(crossing).toBe(true);
  });

  it("generates missing and NaN coordinates", () => {
    const nodes = samples.flatMap((s) => s.extract.nodes);
    expect(nodes.some((n) => n.lat === undefined || n.lon === undefined)).toBe(true);
    expect(nodes.some((n) => Number.isNaN(n.lat) || Number.isNaN(n.lon))).toBe(true);
    expect(samples.some((s) => s.meta.defectiveNodeIds.length > 0)).toBe(true);
  });

  it("generates dangling node references that match no node", () => {
    const hit = samples.some((s) => {
      if (s.meta.danglingRefs === 0) return false;
      const ids = new Set(s.extract.nodes.map((n) => n.id));
      return s.extract.ways.some((w) => w.nodes.some((id) => !ids.has(id)));
    });
    expect(hit).toBe(true);
  });

  it("generates ways that cross a grid segment without a shared node", () => {
    const hit = samples.find((s) => s.meta.crossingWayIds.length > 0);
    expect(hit).toBeDefined();
    const way = hit!.extract.ways.find((w) => w.id === hit!.meta.crossingWayIds[0]);
    expect(way).toBeDefined();
    expect(way!.nodes.length).toBe(2);
  });

  it("generates kept highways and excluded ones", () => {
    const hw = new Set(allWays.map((w) => w.tags.highway));
    for (const h of KEPT_HIGHWAYS) expect(hw.has(h)).toBe(true);
    expect(hw.has("motorway")).toBe(true);
    expect(hw.has("footway")).toBe(true);
    expect(hw.has(undefined)).toBe(true);
  });

  it("reports how many grids have at least 20 nodes", () => {
    const big = samples.filter((s) => s.meta.gridWidth * s.meta.gridHeight >= 20).length;
    console.info(`grids with >= 20 grid nodes: ${big} of ${samples.length}`);
    expect(big).toBeGreaterThan(0);
  });
});

// ------------------------------------------------------------- oracles

function corridor(id: string, from: number, to: number, length: number): Corridor {
  return { id, from, to, length, polyline: [[0, 0], [length, 0]] };
}

function maze(junctionIds: number[], corridors: Corridor[], puppyStart = junctionIds[0]!, den = junctionIds[0]!, powerUps: number[] = []): Maze {
  return {
    generatorVersion: "test",
    attribution: "test",
    neighbourhoodId: "test",
    seed: 1,
    bbox: SYNTHETIC_BBOX,
    origin: { lat: 0, lon: 0 },
    junctions: junctionIds.map((id) => ({ id, x: 0, y: 0 })),
    corridors,
    treats: [],
    powerUps: powerUps.map((junctionId) => ({ junctionId })),
    puppyStart,
    den,
  };
}

describe("maze-checks oracles", () => {
  const triangle = maze(
    [0, 1, 2, 3],
    [corridor("a", 0, 1, 1), corridor("b", 0, 1, 0.5), corridor("c", 1, 2, 2), corridor("d", 0, 2, 5)],
  );

  it("mm rounds metres to millimetres", () => {
    expect(mm(1.2346)).toBe(1235);
    expect(mm(0)).toBe(0);
  });

  it("reachableFrom and isConnected handle connected, split and empty mazes", () => {
    expect([...reachableFrom(triangle, 0)].sort()).toEqual([0, 1, 2]);
    expect(reachableFrom(triangle, 99).size).toBe(0);
    expect(isConnected(triangle)).toBe(false); // junction 3 is isolated
    const joined = maze([0, 1, 2], [corridor("a", 0, 1, 1), corridor("b", 1, 2, 1)]);
    expect(isConnected(joined)).toBe(true);
    expect(isConnected(maze([], []))).toBe(false);
  });

  it("allTargetsReachable checks den and power-ups from puppy start", () => {
    const ok = maze([0, 1, 2], [corridor("a", 0, 1, 1), corridor("b", 1, 2, 1)], 0, 2, [1]);
    expect(allTargetsReachable(ok)).toBe(true);
    const bad = maze([0, 1, 2], [corridor("a", 0, 1, 1)], 0, 1, [2]);
    expect(allTargetsReachable(bad)).toBe(false);
    const badDen = maze([0, 1, 2], [corridor("a", 0, 1, 1)], 0, 2, []);
    expect(allTargetsReachable(badDen)).toBe(false);
  });

  it("floydWarshallMm gives shortest distances in mm, using the shorter parallel corridor", () => {
    const t = floydWarshallMm(triangle);
    expect(distanceMm(t, 0, 0)).toBe(0);
    expect(distanceMm(t, 0, 1)).toBe(500);
    expect(distanceMm(t, 1, 0)).toBe(500);
    expect(distanceMm(t, 0, 2)).toBe(2500); // via 1, not the direct 5 m corridor
    expect(distanceMm(t, 0, 3)).toBe(Infinity);
    expect(distanceMm(t, 0, 99)).toBe(Infinity);
  });

  it("degrees counts corridor ends, a loop counting twice", () => {
    const m = maze([0, 1], [corridor("a", 0, 1, 1), corridor("l", 1, 1, 3)]);
    const d = degrees(m);
    expect(d.get(0)).toBe(1);
    expect(d.get(1)).toBe(3);
  });

  it("deadEnds measures walks to the first Degree 3+ Junction and skips isolated paths", () => {
    // Hub 0 (degree 3) with arms: 1 (10 m), 2-3 (5 m + 7 m), 4 (20 m). Isolated path 5-6.
    const m = maze(
      [0, 1, 2, 3, 4, 5, 6],
      [
        corridor("a", 0, 1, 10),
        corridor("b", 0, 2, 5),
        corridor("c", 2, 3, 7),
        corridor("d", 0, 4, 20),
        corridor("e", 5, 6, 9),
      ],
    );
    const ends = deadEnds(m)
      .map((e) => [e.junctionId, e.lengthMm])
      .sort((a, b) => a[0]! - b[0]!);
    expect(ends).toEqual([
      [1, 10000],
      [3, 12000],
      [4, 20000],
    ]);
  });

  it("haversineMetres matches a known distance", () => {
    expect(haversineMetres(10, 20, 10, 20)).toBe(0);
    const oneDegreeLat = (6371008.8 * Math.PI) / 180; // about 111194.93 m
    expect(Math.abs(haversineMetres(0, 0, 1, 0) - oneDegreeLat)).toBeLessThan(0.01);
    expect(Math.abs(haversineMetres(0, 0, 0, 1) - oneDegreeLat)).toBeLessThan(0.01);
  });

  describe("wayIsKept table", () => {
    const cases: [string, Record<string, string>, boolean][] = [
      ["residential", { highway: "residential" }, true],
      ["tertiary", { highway: "tertiary" }, true],
      ["secondary", { highway: "secondary" }, true],
      ["primary", { highway: "primary" }, true],
      ["unclassified", { highway: "unclassified" }, true],
      ["living_street", { highway: "living_street" }, true],
      ["pedestrian", { highway: "pedestrian" }, true],
      ["named service", { highway: "service", name: "Alley" }, true],
      ["unnamed service", { highway: "service" }, false],
      ["empty-name service", { highway: "service", name: "" }, false],
      ["motorway", { highway: "motorway" }, false],
      ["footway", { highway: "footway" }, false],
      ["no highway tag", { name: "x" }, false],
      ["empty highway", { highway: "" }, false],
      ["access private", { highway: "residential", access: "private" }, false],
      ["access no", { highway: "residential", access: "no" }, false],
      ["access yes", { highway: "residential", access: "yes" }, true],
      ["area yes", { highway: "residential", area: "yes" }, false],
      ["area no", { highway: "residential", area: "no" }, true],
      ["oneway still kept", { highway: "residential", oneway: "yes" }, true],
    ];
    it.each(cases)("%s", (_name, tags, expected) => {
      expect(wayIsKept({ tags })).toBe(expected);
    });
  });
});
