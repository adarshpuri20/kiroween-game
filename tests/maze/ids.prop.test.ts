import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { generateMaze, serializeMaze } from "../../maze/index";
import type { Maze, Preset } from "../../maze/index";
import { GASLAMP_PRESET } from "./support/gaslamp";
import { syntheticPresetArb } from "./support/synthetic-extract";
import { PROP_CONFIG } from "./support/prop-config";

const SEED = 12345;

/** Small deterministic PRNG (mulberry32) for permutations; no Math.random. */
function prng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
}

function shuffled<T>(items: readonly T[], seed: number): T[] {
  const rnd = prng(seed);
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [out[i], out[j]] = [out[j] as T, out[i] as T];
  }
  return out;
}

/**
 * Permutes nodes and ways. Nodes are first deduplicated by id (first occurrence wins), because the
 * first-occurrence rule makes the order of same-id nodes with different coordinates significant.
 * The baseline uses the same deduplicated nodes, so only the order differs between the two runs.
 */
function dedupeNodes(preset: Preset): Preset {
  const seen = new Set<number>();
  const nodes = preset.extract.nodes.filter((n) => (seen.has(n.id) ? false : (seen.add(n.id), true)));
  return { ...preset, extract: { ...preset.extract, nodes } };
}

function permute(preset: Preset, permSeed: number): Preset {
  return {
    ...preset,
    extract: {
      nodes: shuffled(preset.extract.nodes, permSeed),
      ways: shuffled(preset.extract.ways, permSeed ^ 0x9e3779b9),
    },
  };
}

function offsetWayIds(preset: Preset, offset: number): Preset {
  return {
    ...preset,
    extract: { ...preset.extract, ways: preset.extract.ways.map((w) => ({ ...w, id: w.id + offset })) },
  };
}

function gen(preset: Preset): { ok: true; maze: Maze } | { ok: false; kind: string } {
  const r = generateMaze(preset, SEED);
  if (r.ok) return { ok: true, maze: r.value };
  expect(typeof (r.error as { kind?: unknown }).kind).toBe("string");
  return { ok: false, kind: (r.error as { kind: string }).kind };
}

const CORRIDOR_ID = /^(\d+)-(\d+)(?:-(\d+))?(?:~(\d+))?$/;

function checkIds(preset: Preset, maze: Maze): void {
  const nodeIds = new Set(preset.extract.nodes.map((n) => n.id));
  for (const j of maze.junctions) expect(nodeIds.has(j.id)).toBe(true);
  const seen = new Set<string>();
  for (const c of maze.corridors) {
    expect(seen.has(c.id)).toBe(false);
    seen.add(c.id);
    const m = CORRIDOR_ID.exec(c.id);
    expect(m).not.toBeNull();
    if (!m) continue;
    expect(c.from <= c.to).toBe(true);
    expect(Number(m[1])).toBe(c.from);
    expect(Number(m[2])).toBe(c.to);
    if (m[3] !== undefined) expect(nodeIds.has(Number(m[3]))).toBe(true);
    if (m[4] !== undefined) expect(Number(m[4])).toBeGreaterThanOrEqual(2);
  }
}

function checkOrder(preset: Preset, permSeed: number): void {
  const base = dedupeNodes(preset);
  const a = gen(base);
  const b = gen(permute(base, permSeed));
  expect(b.ok).toBe(a.ok);
  if (a.ok && b.ok) expect(serializeMaze(b.maze) === serializeMaze(a.maze)).toBe(true);
  else if (!a.ok && !b.ok) expect(b.kind).toBe(a.kind);
}

function checkIdsOf(preset: Preset): void {
  const a = gen(preset);
  if (a.ok) checkIds(preset, a.maze);
}

function checkOffset(preset: Preset, offset: number): void {
  const a = gen(preset);
  const b = gen(offsetWayIds(preset, offset));
  expect(b.ok).toBe(a.ok);
  if (a.ok && b.ok) expect(serializeMaze(b.maze) === serializeMaze(a.maze)).toBe(true);
  else if (!a.ok && !b.ok) expect(b.kind).toBe(a.kind);
}

const permSeedArb = fc.integer({ min: 0, max: 2 ** 32 - 1 });
const offsetArb = fc.integer({ min: 1, max: 1_000_000 });

// Feature: maze-core, Property 14: Identifiers are derived from OSM data only
describe("Feature: maze-core, Property 14: Identifiers are derived from OSM data only", () => {
  // Validates: Requirements 5.10, 5.11, 5.12, 5.13, 5.14, 5.15
  it("synthetic: permuting nodes and ways (nodes deduplicated by id first) gives identical output", () => {
    fc.assert(fc.property(syntheticPresetArb, permSeedArb, (p, s) => checkOrder(p, s)), PROP_CONFIG);
  });

  // Validates: Requirements 5.10, 5.11, 5.12, 5.13, 5.14, 5.15
  it("Gaslamp: permuting nodes and ways gives identical output", () => {
    fc.assert(fc.property(permSeedArb, (s) => checkOrder(GASLAMP_PRESET, s)), { ...PROP_CONFIG, numRuns: 5 });
  });

  // Validates: Requirements 5.10, 5.11, 5.12, 5.13, 5.14, 5.15
  it("synthetic: junction and corridor ids come from OSM node ids and follow the pattern", () => {
    fc.assert(fc.property(syntheticPresetArb, (p) => checkIdsOf(p)), PROP_CONFIG);
  });

  // Validates: Requirements 5.10, 5.11, 5.12, 5.13, 5.14, 5.15
  it("Gaslamp: junction and corridor ids come from OSM node ids and follow the pattern", () => {
    checkIdsOf(GASLAMP_PRESET);
    const r = gen(GASLAMP_PRESET);
    expect(r.ok).toBe(true);
  });

  // Validates: Requirements 5.10, 5.11, 5.12, 5.13, 5.14, 5.15
  // Observation (not asserted): changing the relative order of way ids is not covered here.
  it("synthetic: adding a constant offset to all way ids does not change the Maze", () => {
    fc.assert(fc.property(syntheticPresetArb, offsetArb, (p, o) => checkOffset(p, o)), PROP_CONFIG);
  });

  // Validates: Requirements 5.10, 5.11, 5.12, 5.13, 5.14, 5.15
  it("Gaslamp: adding a constant offset to all way ids does not change the Maze", () => {
    fc.assert(fc.property(offsetArb, (o) => checkOffset(GASLAMP_PRESET, o)), { ...PROP_CONFIG, numRuns: 5 });
  });
});
