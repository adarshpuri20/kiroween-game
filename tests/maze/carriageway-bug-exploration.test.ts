// Bug condition exploration (spec maze-dual-carriageway-and-wraps, task 1).
//
// These tests assert the EXPECTED behaviour after the fix, so they FAIL on the unfixed generator
// (1.1.0). The failure is the proof that the bug exists. Do not "fix" them while the generator is
// unfixed. Task 3.12 re-runs this same file; it must pass once the fix is in.
//
// Scope: GASLAMP_PRESET at seed 0, plus one hand-built extract with two one-way carriageways 11 m
// apart. Geometry rules are re-implemented here so the test does not depend on code the fix adds.

import { describe, expect, it } from "vitest";
import { generateMaze } from "../../maze/generate";
import { edgeInfo, halfExtents, BOUNDARY_TOLERANCE_M } from "../../maze/portals";
import { makeProjection } from "../../maze/projection";
import { shadowedCorridors } from "../../maze/shadow";
import type { Bbox, Corridor, Maze, OsmExtract, OsmNode, OsmWay, Preset } from "../../maze/types";
import { GASLAMP_PRESET } from "./support/gaslamp";

type Pt = readonly [number, number];
type EndCaps = { junctionId: number; side: string }[];

const STREET_WIDTH_M = 22;
const SAMPLE_M = 4;
const MIN_SHARE = 0.9;
const CLOSE_JUNCTION_M = 12;

// ---- geometry (independent of the generator) ----

function samplePolyline(poly: readonly Pt[], n: number): Pt[] {
  const cum = [0];
  for (let i = 1; i < poly.length; i++) {
    cum.push(cum[i - 1]! + Math.hypot(poly[i]![0] - poly[i - 1]![0], poly[i]![1] - poly[i - 1]![1]));
  }
  const total = cum[cum.length - 1]!;
  const out: Pt[] = [];
  let seg = 1;
  for (let k = 0; k < n; k++) {
    const d = ((k + 0.5) / n) * total;
    while (seg < poly.length - 1 && cum[seg]! < d) seg++;
    const a = poly[seg - 1]!;
    const b = poly[seg]!;
    const len = cum[seg]! - cum[seg - 1]!;
    const t = len > 0 ? (d - cum[seg - 1]!) / len : 0;
    out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
  }
  return out;
}

function distToPolyline(p: Pt, poly: readonly Pt[]): number {
  let best = Infinity;
  for (let i = 1; i < poly.length; i++) {
    const a = poly[i - 1]!;
    const b = poly[i]!;
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const l2 = dx * dx + dy * dy;
    const t = l2 > 0 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2)) : 0;
    best = Math.min(best, Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy));
  }
  return best;
}

/** Share of `a`'s samples (every 4 m, at least 3) that lie strictly within 22 m of `b`. */
function share(a: Corridor, b: Corridor): number {
  const n = Math.max(3, Math.round(a.length / SAMPLE_M));
  const samples = samplePolyline(a.polyline, n);
  return samples.filter((s) => distToPolyline(s, b.polyline) < STREET_WIDTH_M).length / samples.length;
}

function carriagewayPairs(corridors: readonly Corridor[]): string[] {
  const out: string[] = [];
  for (let i = 0; i < corridors.length; i++) {
    for (let j = i + 1; j < corridors.length; j++) {
      const a = corridors[i]!;
      const b = corridors[j]!;
      const sa = share(a, b);
      const sb = share(b, a);
      if (sa >= MIN_SHARE && sb >= MIN_SHARE) {
        out.push(`${a.id} + ${b.id} (share ${sa.toFixed(2)}, ${sb.toFixed(2)})`);
      }
    }
  }
  return out;
}

function closeJunctionPairs(maze: Maze): string[] {
  const out: string[] = [];
  for (let i = 0; i < maze.junctions.length; i++) {
    for (let j = i + 1; j < maze.junctions.length; j++) {
      const p = maze.junctions[i]!;
      const q = maze.junctions[j]!;
      const d = Math.hypot(p.x - q.x, p.y - q.y);
      if (d < CLOSE_JUNCTION_M) out.push(`${p.id} - ${q.id} (${d.toFixed(2)} m)`);
    }
  }
  return out;
}

/** Degree-1 junctions within the boundary tolerance of the bbox edge, excluding start and den. */
function edgeEnds(maze: Maze): { id: number; side: string }[] {
  const degree = new Map<number, number>();
  for (const c of maze.corridors) {
    degree.set(c.from, (degree.get(c.from) ?? 0) + 1);
    degree.set(c.to, (degree.get(c.to) ?? 0) + 1);
  }
  const { halfW, halfH } = halfExtents(maze.bbox);
  const out: { id: number; side: string }[] = [];
  for (const j of maze.junctions) {
    if (degree.get(j.id) !== 1 || j.id === maze.puppyStart || j.id === maze.den) continue;
    const e = edgeInfo(halfW, halfH, j);
    if (e.distance <= BOUNDARY_TOLERANCE_M) out.push({ id: j.id, side: e.side });
  }
  return out;
}

function uncoveredEdgeEnds(maze: Maze): string[] {
  const covered = new Set<number>();
  for (const p of maze.portals ?? []) {
    covered.add(p.from);
    covered.add(p.to);
  }
  for (const c of (maze as Maze & { endCaps?: EndCaps }).endCaps ?? []) covered.add(c.junctionId);
  return edgeEnds(maze)
    .filter((e) => !covered.has(e.id))
    .map((e) => `${e.id} (${e.side})`);
}

// ---- Gaslamp one-way tag check ----

/** Travel direction of a corridor in its ID orientation (low -> high): 1, -1, or 0 two-way. */
function corridorDir(id: string, ways: readonly OsmWay[]): { dir: number; wayId: number; oneway: string } | null {
  const [lowS, highS, midS] = id.split("-");
  if (lowS === undefined || highS === undefined || midS === undefined) return null;
  const low = Number(lowS);
  const high = Number(highS);
  const mid = Number(midS);
  for (const w of ways) {
    const im = w.nodes.indexOf(mid);
    if (im < 0) continue;
    const il = w.nodes.indexOf(low);
    const ih = w.nodes.indexOf(high);
    let forward: boolean;
    if (il >= 0) forward = il < im;
    else if (ih >= 0) forward = im < ih;
    else continue;
    const tag = w.tags.oneway ?? "";
    const dir = tag === "yes" || tag === "true" || tag === "1" ? 1 : tag === "-1" ? -1 : 0;
    return { dir: dir === 0 ? 0 : forward ? dir : -dir, wayId: w.id, oneway: tag };
  }
  return null;
}

const GASLAMP_PAIRS: [string, string][] = [
  ["49080850-1041765553-5837177069", "49080850-49112938-5837177078"],
  ["1041765553-10040862974-10281361616", "49112938-10040862975-10281361617"],
];

// ---- synthetic extract: two one-way carriageways 11 m apart ----

const SYN_BBOX: Bbox = { south: 32.709, west: -117.1637, north: 32.7144, east: -117.1573 };

function buildDualStreet(): Preset {
  const proj = makeProjection(SYN_BBOX);
  const nodes: OsmNode[] = [];
  const at = (id: number, x: number, y: number): number => {
    const { lat, lon } = proj.unproject(x, y);
    nodes.push({ id, lat, lon });
    return id;
  };
  const sw = at(1, -150, -150);
  const se = at(2, 150, -150);
  const ne = at(3, 150, 150);
  const nw = at(4, -150, 150);
  const w = at(5, -150, 0); // shared west junction of both carriageways
  const e1 = at(6, 150, -5.5);
  const e2 = at(7, 150, 5.5);
  const a1 = at(8, -140, -5.5);
  const b1 = at(9, -140, 5.5);
  const ways: OsmWay[] = [
    { id: 100, nodes: [sw, se], tags: { highway: "residential" } },
    { id: 101, nodes: [nw, ne], tags: { highway: "residential" } },
    { id: 102, nodes: [sw, w, nw], tags: { highway: "residential" } },
    { id: 103, nodes: [se, e1, e2, ne], tags: { highway: "residential" } },
    // Carriageway A runs west to east, carriageway B east to west, 11 m apart.
    { id: 110, nodes: [w, a1, e1], tags: { highway: "residential", oneway: "yes" } },
    { id: 111, nodes: [e2, b1, w], tags: { highway: "residential", oneway: "yes" } },
  ];
  const extract: OsmExtract = { nodes, ways };
  return { shortName: "dual-street", bbox: SYN_BBOX, extract };
}

function dualStreetMaze(): Maze {
  const r = generateMaze(buildDualStreet(), 0, { minJunctions: 2, powerUpCount: 0 });
  if (!r.ok) throw new Error(`synthetic dual street failed: ${JSON.stringify(r.error)}`);
  return r.value;
}

/** Long corridors lying inside the 11 m strip along the dual street (both carriageways). */
function stripCorridors(maze: Maze): Corridor[] {
  return maze.corridors.filter(
    (c) => c.length > 100 && c.polyline.every(([, y]) => Math.abs(y) <= 6.5),
  );
}

// ---- tests ----

function gaslamp(): Maze {
  const r = generateMaze(GASLAMP_PRESET, 0);
  if (!r.ok) throw new Error(`Gaslamp failed: ${JSON.stringify(r.error)}`);
  return r.value;
}

describe("Bug condition exploration: dual carriageways and edge wraps (EXPECTED TO FAIL before the fix)", () => {
  describe("precondition: both Gaslamp pairs are one-way and opposed", () => {
    it("tags both pairs one-way in opposite directions", () => {
      const ways = GASLAMP_PRESET.extract.ways;
      for (const [x, y] of GASLAMP_PAIRS) {
        const dx = corridorDir(x, ways);
        const dy = corridorDir(y, ways);
        expect(dx, `way for ${x}`).not.toBeNull();
        expect(dy, `way for ${y}`).not.toBeNull();
        expect(dx!.dir, `${x} (way ${dx!.wayId}, oneway=${dx!.oneway})`).not.toBe(0);
        expect(dy!.dir, `${y} (way ${dy!.wayId}, oneway=${dy!.oneway})`).not.toBe(0);
        expect(dx!.dir * dy!.dir, `${x} vs ${y}`).toBe(-1);
      }
    });
  });

  describe("Gaslamp, seed 0", () => {
    const maze = gaslamp();

    it("has no Carriageway_Pair (90% within 22 m)", () => {
      expect(carriagewayPairs(maze.corridors)).toEqual([]);
    });

    it("has no junction pair closer than 12 m", () => {
      expect(closeJunctionPairs(maze)).toEqual([]);
    });

    it("has no shadowed corridor", () => {
      expect([...shadowedCorridors(maze.corridors)]).toEqual([]);
    });

    it("has every Edge_End in a portal link or endCaps", () => {
      expect(uncoveredEdgeEnds(maze)).toEqual([]);
    });
  });

  describe("synthetic: two one-way carriageways 11 m apart", () => {
    const maze = dualStreetMaze();

    it("has no Carriageway_Pair", () => {
      expect(carriagewayPairs(maze.corridors)).toEqual([]);
    });

    it("has no junction pair closer than 12 m", () => {
      expect(closeJunctionPairs(maze)).toEqual([]);
    });

    it("has one corridor and one Treat_Row for the street", () => {
      const rows = stripCorridors(maze).map(
        (c) => `${c.id}: ${maze.treats.filter((t) => t.corridorId === c.id).length} treats`,
      );
      expect(rows).toHaveLength(1);
    });
  });
});
