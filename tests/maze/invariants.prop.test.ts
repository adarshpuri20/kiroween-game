// Feature: maze-core, Property 3: Simplification invariants hold
// Validates: Requirements 6.1, 6.2, 6.5, 6.6, 6.11, 6.12, 12.1, 13.3, 13.9
import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { DEFAULT_OPTIONS, generateMaze } from "../../maze";
import type { GeneratorOptions, Maze, Preset } from "../../maze";
import { halfExtents, isBoundary } from "../../maze/portals";
import { GASLAMP_PRESET } from "./support/gaslamp";
import { degrees, deadEnds, mm } from "./support/maze-checks";
import { PROP_CONFIG } from "./support/prop-config";
import { syntheticPresetArb } from "./support/synthetic-extract";

/** Slack for the centimetre rounding of Local_Plane positions. */
const POSITION_SLACK_MM = 10;

function violations(maze: Maze, opts: GeneratorOptions): string[] {
  const bad: string[] = [];
  const mergeMm = mm(opts.mergeDistance);
  const thresholdMm = Math.round(opts.deadEndThreshold * 1000);
  const deg = degrees(maze);

  for (const c of maze.corridors) {
    if (!(c.length > 0)) bad.push(`zero-length corridor ${c.id}`);
    if (mm(c.length) + POSITION_SLACK_MM < mergeMm) bad.push(`corridor ${c.id} shorter than mergeDistance: ${c.length}`);
    if (c.polyline.length < 2) bad.push(`corridor ${c.id} polyline has ${c.polyline.length} points`);
  }
  // Changed on purpose (Requirement 29.3, 29.4): a boundary stub is kept whatever its length.
  const { halfW, halfH } = halfExtents(maze.bbox);
  const byId = new Map(maze.junctions.map((j) => [j.id, j]));
  for (const d of deadEnds(maze)) {
    if (isBoundary(halfW, halfH, byId.get(d.junctionId)!)) continue;
    if (d.lengthMm < thresholdMm) bad.push(`dead end at ${d.junctionId} is ${d.lengthMm} mm < ${thresholdMm} mm`);
  }
  for (const j of maze.junctions) {
    if (deg.get(j.id) !== 2) continue;
    // Only a lone self-loop Junction may have Degree 2.
    const loneLoop = maze.corridors.length > 0 && maze.corridors.filter((c) => c.from === j.id || c.to === j.id).length === 1 &&
      maze.corridors.some((c) => c.from === j.id && c.to === j.id);
    if (!loneLoop) bad.push(`junction ${j.id} has Degree 2 and is not a lone-loop junction`);
  }
  return bad;
}

function check(preset: Preset, seed: number, opts: GeneratorOptions): void {
  const result = generateMaze(preset, seed, opts);
  if (!result.ok) {
    // Vacuous for this case, but the only allowed failure is a too-small maze.
    expect(result.error.kind).toBe("maze-too-small");
    return;
  }
  expect(violations(result.value, opts)).toEqual([]);
}

const optionsArb: fc.Arbitrary<GeneratorOptions> = fc
  .record({
    deadEndThreshold: fc.integer({ min: 0, max: 80 }),
    mergeDistance: fc.integer({ min: 1, max: 20 }),
  })
  .map((v) => ({ ...DEFAULT_OPTIONS, ...v, minJunctions: 4, powerUpCount: 2 }));

const seedArb = fc.integer({ min: 0, max: 2 ** 31 - 1 });

describe("Feature: maze-core, Property 3: Simplification invariants hold", () => {
  // Validates: Requirements 6.1, 6.2, 6.5, 6.6, 6.11, 6.12, 12.1, 13.3, 13.9
  test("synthetic extracts, default options", () => {
    fc.assert(
      fc.property(syntheticPresetArb, seedArb, (preset, seed) => {
        check(preset, seed, { ...DEFAULT_OPTIONS, minJunctions: 4, powerUpCount: 2 });
      }),
      PROP_CONFIG,
    );
  });

  // Validates: Requirements 6.1, 6.2, 6.5, 6.6, 6.11, 6.12, 12.1, 13.3, 13.9
  test("synthetic extracts, varied deadEndThreshold and mergeDistance", () => {
    fc.assert(
      fc.property(syntheticPresetArb, seedArb, optionsArb, (preset, seed, opts) => {
        check(preset, seed, opts);
      }),
      PROP_CONFIG,
    );
  });

  // Validates: Requirements 6.1, 6.2, 6.5, 6.6, 6.11, 6.12, 12.1, 13.3, 13.9
  test("real Gaslamp preset, default options", () => {
    const result = generateMaze(GASLAMP_PRESET, 1, DEFAULT_OPTIONS);
    expect(result.ok).toBe(true);
    if (result.ok) expect(violations(result.value, DEFAULT_OPTIONS)).toEqual([]);
  });

  // Validates: Requirements 6.1, 6.2, 6.5, 6.6, 6.11, 6.12, 12.1, 13.3, 13.9
  test("real Gaslamp preset, varied options and seeds", () => {
    fc.assert(
      fc.property(seedArb, optionsArb, (seed, opts) => {
        check(GASLAMP_PRESET, seed, opts);
      }),
      { ...PROP_CONFIG, numRuns: 25 },
    );
  });
});

describe("Feature: maze-core, Property 3: non-vacuity", () => {
  // Validates: Requirements 6.1, 6.2, 6.5, 6.6, 6.11, 6.12, 12.1, 13.3, 13.9
  test("a useful share of synthetic extracts yield a maze", () => {
    let ok = 0;
    let total = 0;
    fc.assert(
      fc.property(syntheticPresetArb, seedArb, (preset, seed) => {
        total++;
        if (generateMaze(preset, seed, { ...DEFAULT_OPTIONS, minJunctions: 4, powerUpCount: 2 }).ok) ok++;
      }),
      PROP_CONFIG,
    );
    expect(ok / total).toBeGreaterThan(0.2);
  });
});
