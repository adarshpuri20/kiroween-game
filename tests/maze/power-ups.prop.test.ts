import { describe, expect, test } from "vitest";
import fc from "fast-check";
import { generateMaze } from "../../maze/index";
import type { Maze } from "../../maze/types";
import { syntheticPresetArb } from "./support/synthetic-extract";
import { GASLAMP_PRESET } from "./support/gaslamp";
import { PROP_CONFIG } from "./support/prop-config";
import { distanceMm, floydWarshallMm } from "./support/maze-checks";

/** Independent greedy farthest-point replay using oracle distances. Returns sorted junction IDs. */
function replay(maze: Maze, count: number): number[] {
  const table = floydWarshallMm(maze);
  const anchors = [maze.puppyStart, maze.den];
  // Portal ends are excluded candidates (Requirement 29, Forest 2026-11-18); distances unchanged.
  const portalEnds = new Set((maze.portals ?? []).flatMap((p) => [p.from, p.to]));
  const candidates = maze.junctions
    .map((j) => j.id)
    .filter((id) => id !== maze.puppyStart && id !== maze.den && !portalEnds.has(id))
    .sort((a, b) => a - b);
  const chosen: number[] = [];
  while (chosen.length < count) {
    let best: number | undefined;
    let bestScore = -1;
    for (const id of candidates) {
      if (chosen.includes(id)) continue;
      let score = Infinity;
      for (const a of [...anchors, ...chosen]) score = Math.min(score, distanceMm(table, id, a));
      if (score > bestScore) {
        bestScore = score;
        best = id; // candidates ascend, so strict > keeps the smallest ID on ties
      }
    }
    if (best === undefined) break;
    chosen.push(best);
  }
  return chosen.sort((a, b) => a - b);
}

/** Returns a list of violations (empty when the property holds). */
function violations(maze: Maze, count: number): string[] {
  const out: string[] = [];
  const ids = maze.powerUps.map((p) => p.junctionId);
  const portalEnds = new Set((maze.portals ?? []).flatMap((p) => [p.from, p.to]));
  const junctionIds = new Set(maze.junctions.map((j) => j.id));
  if (ids.length !== count) out.push(`expected ${count} power-ups, got ${ids.length}`);
  if (new Set(ids).size !== ids.length) out.push("power-up junctions are not distinct");
  for (const id of ids) {
    if (!junctionIds.has(id)) out.push(`power-up ${id} is not a junction`);
    if (id === maze.puppyStart) out.push(`power-up ${id} is puppyStart`);
    if (id === maze.den) out.push(`power-up ${id} is den`);
    if (portalEnds.has(id)) out.push(`power-up ${id} is a portal end`);
  }
  const expected = replay(maze, count);
  const actual = [...ids].sort((a, b) => a - b);
  if (JSON.stringify(expected) !== JSON.stringify(actual)) {
    out.push(`greedy replay ${JSON.stringify(expected)} != maze ${JSON.stringify(actual)}`);
  }
  return out;
}

const countArb = fc.integer({ min: 1, max: 6 });
const seedArb = fc.integer({ min: 0, max: 2 ** 31 - 1 });

// Feature: maze-core, Property 17: Power-ups follow farthest-point selection
// Validates: Requirements 9.1, 9.2, 9.3, 9.4
describe("Feature: maze-core, Property 17: Power-ups follow farthest-point selection", () => {
  test("synthetic extracts: power-ups match the independent greedy replay", () => {
    fc.assert(
      fc.property(syntheticPresetArb, seedArb, countArb, (preset, seed, powerUpCount) => {
        const result = generateMaze(preset, seed, { powerUpCount });
        if (!result.ok) {
          expect(result.error.kind).toBe("maze-too-small");
          return;
        }
        expect(violations(result.value, powerUpCount)).toEqual([]);
      }),
      PROP_CONFIG,
    );
  });

  test("real Gaslamp preset: power-ups match the independent greedy replay", () => {
    fc.assert(
      fc.property(seedArb, countArb, (seed, powerUpCount) => {
        const result = generateMaze(GASLAMP_PRESET, seed, { powerUpCount });
        expect(result.ok).toBe(true);
        if (!result.ok) return;
        expect(violations(result.value, powerUpCount)).toEqual([]);
      }),
      { ...PROP_CONFIG, numRuns: 20 },
    );
  });
});
