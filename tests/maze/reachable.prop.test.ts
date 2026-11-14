import { describe, expect, test } from "vitest";
import fc from "fast-check";
import { generateMaze } from "../../maze/index";
import type { Maze } from "../../maze/types";
import { syntheticPresetArb } from "./support/synthetic-extract";
import { GASLAMP_PRESET } from "./support/gaslamp";
import { PROP_CONFIG } from "./support/prop-config";
import { reachableFrom } from "./support/maze-checks";

/** Returns a list of reachability violations (empty when the property holds). */
function violations(maze: Maze): string[] {
  const out: string[] = [];
  const seen = reachableFrom(maze, maze.puppyStart);
  const ids = new Set(maze.junctions.map((j) => j.id));
  const corridors = new Map(maze.corridors.map((c) => [c.id, c]));
  if (!ids.has(maze.puppyStart)) out.push("puppyStart is not a junction");
  if (!seen.has(maze.den)) out.push(`den ${maze.den} unreachable`);
  for (const p of maze.powerUps) {
    if (!seen.has(p.junctionId)) out.push(`power-up junction ${p.junctionId} unreachable`);
  }
  for (const t of maze.treats) {
    const c = corridors.get(t.corridorId);
    if (c === undefined) {
      out.push(`treat refers to missing corridor ${t.corridorId}`);
      continue;
    }
    if (!seen.has(c.from) || !seen.has(c.to)) out.push(`treat on ${c.id} has unreachable endpoint`);
  }
  for (const j of maze.junctions) {
    if (!seen.has(j.id)) out.push(`junction ${j.id} unreachable`);
  }
  return out;
}

// Feature: maze-core, Property 2: Everything is reachable from the Puppy_Start
// Validates: Requirements 8.7, 8.8, 9.5, 13.2
describe("Feature: maze-core, Property 2: Everything is reachable from the Puppy_Start", () => {
  test("synthetic extracts: den, power-ups, treat corridor endpoints reachable", () => {
    fc.assert(
      fc.property(syntheticPresetArb, fc.integer({ min: 0, max: 2 ** 31 - 1 }), (preset, seed) => {
        const result = generateMaze(preset, seed);
        if (!result.ok) {
          // Vacuous for this case, but the only allowed failure is a too-small maze.
          expect(result.error.kind).toBe("maze-too-small");
          return;
        }
        expect(violations(result.value)).toEqual([]);
      }),
      PROP_CONFIG,
    );
  });

  test("real Gaslamp preset: den, power-ups, treat corridor endpoints reachable", () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 2 ** 31 - 1 }), (seed) => {
        const result = generateMaze(GASLAMP_PRESET, seed);
        expect(result.ok).toBe(true);
        if (!result.ok) return;
        expect(violations(result.value)).toEqual([]);
      }),
      { ...PROP_CONFIG, numRuns: 20 },
    );
  });
});
