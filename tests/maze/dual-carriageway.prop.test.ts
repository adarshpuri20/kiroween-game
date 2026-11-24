// Property 3 (bugfix maze-dual-carriageway-and-wraps, task 3.10): permanent generator properties.
// Fast-check through prop-config over syntheticPresetArb (one-way tags come from synthetic-tags.ts) plus Gaslamp.
// Validates: Requirements 2.5, 2.6, 2.7, 2.8, 2.9, 2.10, 2.11, 2.13, 3.6
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { generateMaze, parseMaze, serializeMaze } from "../../maze";
import { detectCarriagewayPairs } from "../../maze/carriageway";
import { BOUNDARY_TOLERANCE_M, PORTAL_MIN_SEPARATION_M, edgeInfo, halfExtents } from "../../maze/portals";
import { settleGraph } from "../../maze/settle";
import { shadowedCorridors } from "../../maze/shadow";
import type { Maze, Preset } from "../../maze/types";
import { GASLAMP_PRESET } from "./support/gaslamp";
import { carriagewayPairs, closeJunctionPairs } from "./support/bug-condition";
import { PROP_CONFIG } from "./support/prop-config";
import { graphKey, settledGraph } from "./support/settled-graph";
import { syntheticPresetArb } from "./support/synthetic-extract";

const seedArb = fc.integer({ min: 0, max: 4294967295 });
const keyArb = fc.array(fc.nat(), { minLength: 32, maxLength: 32 });
const GASLAMP_CONFIG = { ...PROP_CONFIG, numRuns: 10 };

/** Reorders by a numeric key; stable for equal keys. */
function reorder<T>(xs: readonly T[], key: readonly number[], off: number): T[] {
  return xs
    .map((x, i) => ({ x, i, k: key[(i + off) % key.length] as number }))
    .sort((p, q) => p.k - q.k || p.i - q.i)
    .map((e) => e.x);
}

function shuffled(p: Preset, key: readonly number[]): Preset {
  return { ...p, extract: { nodes: reorder(p.extract.nodes, key, 0), ways: reorder(p.extract.ways, key, 11) } };
}

function build(preset: Preset, seed: number): Maze | null {
  const r = generateMaze(preset, seed);
  return r.ok ? r.value : null;
}

/** Degree-1 junctions within the boundary tolerance of the Bbox edge, excluding Puppy_Start and Den. */
function edgeEnds(m: Maze): number[] {
  const deg = new Map<number, number>();
  for (const c of m.corridors) {
    deg.set(c.from, (deg.get(c.from) ?? 0) + 1);
    deg.set(c.to, (deg.get(c.to) ?? 0) + 1);
  }
  const { halfW, halfH } = halfExtents(m.bbox);
  return m.junctions
    .filter(
      (j) =>
        deg.get(j.id) === 1 &&
        j.id !== m.puppyStart &&
        j.id !== m.den &&
        edgeInfo(halfW, halfH, j).distance <= BOUNDARY_TOLERANCE_M,
    )
    .map((j) => j.id)
    .sort((a, b) => a - b);
}

/** Every structural clause of Property 3 for one generated maze. Failures name the clause. */
function checkMaze(m: Maze, strictGeometry: boolean): void {
  const pos = new Map(m.junctions.map((j) => [j.id, j]));
  // No Carriageway_Pair (geometry rule: each at least 90% within 22 m of the other).
  // The independent geometry rule (90% within 22 m) is exact for Gaslamp, where every dual carriageway is tagged
  // one-way. On synthetic presets it also matches two-way duplicates and short corridors meeting at a sharp angle,
  // which the spec never collapses ("two-way or mixed streets are never collapsed"), so there the check is the
  // generator's own rule on the settled graph (see checkNoOpposedPair).
  if (strictGeometry) expect(carriagewayPairs(m.corridors), "carriageway pairs").toEqual([]);
  // No junction pair under 12 m.
  expect(closeJunctionPairs(m), "junction pairs under 12 m").toEqual([]);
  // No zero-length corridor.
  for (const c of m.corridors) expect(c.length, `corridor ${c.id} length`).toBeGreaterThan(0);

  // Every Edge_End is in exactly one portal link or exactly one End_Cap, and nothing else is.
  const portals = m.portals ?? [];
  const caps = m.endCaps ?? [];
  const covered = [...portals.flatMap((p) => [p.from, p.to]), ...caps.map((c) => c.junctionId)].sort((a, b) => a - b);
  expect(covered, "portal ends plus caps equal the Edge_Ends, each once").toEqual(edgeEnds(m));

  // Links are at least 60 m long.
  for (const p of portals) {
    const a = pos.get(p.from)!;
    const b = pos.get(p.to)!;
    expect(Math.hypot(a.x - b.x, a.y - b.y), `link ${p.from}-${p.to}`).toBeGreaterThanOrEqual(PORTAL_MIN_SEPARATION_M);
  }
  // Puppy_Start and Den are neither a portal end nor a cap; power-ups are not on portal ends (a capped end may hold one).
  const portalEnds = new Set(portals.flatMap((p) => [p.from, p.to]));
  const capEnds = new Set(caps.map((c) => c.junctionId));
  for (const id of [m.puppyStart, m.den]) {
    expect(portalEnds.has(id) || capEnds.has(id), `junction ${id} is a portal end or cap`).toBe(false);
  }
  for (const p of m.powerUps) expect(portalEnds.has(p.junctionId), `power-up ${p.junctionId} on a portal end`).toBe(false);
  // Every treat is on a non-shadowed corridor of the final maze.
  const shadowed = shadowedCorridors(m.corridors);
  for (const t of m.treats) expect(shadowed.has(t.corridorId), `treat on shadowed ${t.corridorId}`).toBe(false);
}

function checkDeterminism(preset: Preset, seed: number, key: readonly number[]): void {
  const m = build(preset, seed);
  const again = build(preset, seed);
  const swapped = build(shuffled(preset, key), seed);
  if (m === null) {
    expect(again).toBeNull();
    expect(swapped).toBeNull();
    return;
  }
  expect(again).not.toBeNull();
  expect(swapped).not.toBeNull();
  const text = serializeMaze(m);
  expect(serializeMaze(again!)).toBe(text);
  expect(serializeMaze(swapped!)).toBe(text);
}

function checkRoundTrip(m: Maze): void {
  const text = serializeMaze(m);
  const parsed = parseMaze(text);
  expect(parsed.ok).toBe(true);
  if (!parsed.ok) return;
  expect(parsed.value).toEqual(m);
  expect(serializeMaze(parsed.value)).toBe(text);
}

/** No opposed one-way pair is left in the settled graph (the generator's pair rule, with the tags it reads). */
function checkNoOpposedPair(preset: Preset): void {
  expect(detectCarriagewayPairs(settledGraph(preset).graph)).toEqual([]);
}

function checkSettleIdempotent(preset: Preset): void {
  const { graph, opts, keepStart } = settledGraph(preset);
  const again = settleGraph(graph, opts, keepStart);
  expect(graphKey(again)).toBe(graphKey(graph));
}

describe("Property 3: permanent generator properties on synthetic presets", () => {
  it("structure: no pair, no close junctions, no zero-length corridor, every Edge_End wrapped or capped", () => {
    fc.assert(
      fc.property(syntheticPresetArb, seedArb, (preset, seed) => {
        const m = build(preset, seed);
        checkNoOpposedPair(preset);
        if (m !== null) checkMaze(m, false);
      }),
      PROP_CONFIG,
    );
  });

  it("same input twice, and shuffled node and way order, give byte-identical text", () => {
    fc.assert(fc.property(syntheticPresetArb, seedArb, keyArb, checkDeterminism), PROP_CONFIG);
  });

  it("parseMaze(serializeMaze(m)) equals m, with adjacent-side portals and endCaps", () => {
    fc.assert(
      fc.property(syntheticPresetArb, seedArb, (preset, seed) => {
        const m = build(preset, seed);
        if (m !== null) checkRoundTrip(m);
      }),
      PROP_CONFIG,
    );
  });

  it("settling a settled graph changes nothing", () => {
    fc.assert(fc.property(syntheticPresetArb, checkSettleIdempotent), PROP_CONFIG);
  });
});

describe("Property 3: permanent generator properties on Gaslamp", () => {
  it("structure holds, with no shadowed corridor at all", () => {
    fc.assert(
      fc.property(seedArb, (seed) => {
        const m = build(GASLAMP_PRESET, seed);
        expect(m).not.toBeNull();
        checkMaze(m!, true);
        expect(shadowedCorridors(m!.corridors).size).toBe(0);
      }),
      GASLAMP_CONFIG,
    );
  });

  it("is deterministic, also with shuffled node and way order", () => {
    fc.assert(fc.property(fc.constant(GASLAMP_PRESET), seedArb, keyArb, checkDeterminism), GASLAMP_CONFIG);
  });

  it("round trips", () => {
    fc.assert(
      fc.property(seedArb, (seed) => checkRoundTrip(build(GASLAMP_PRESET, seed)!)),
      GASLAMP_CONFIG,
    );
  });

  it("settling the settled Gaslamp graph changes nothing", () => {
    checkSettleIdempotent(GASLAMP_PRESET);
  });
});
