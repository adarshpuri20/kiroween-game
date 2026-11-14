import { describe, expect, test } from "vitest";
import fc from "fast-check";
import { generateMaze } from "../../maze/index";
import type { Maze } from "../../maze/types";
import { syntheticPresetArb } from "./support/synthetic-extract";
import { GASLAMP_PRESET } from "./support/gaslamp";
import { PROP_CONFIG } from "./support/prop-config";
import { distanceMm, floydWarshallMm } from "./support/maze-checks";

/** Returns a list of Puppy_Start / Den violations (empty when the property holds). */
function violations(maze: Maze): string[] {
  const out: string[] = [];
  const ids = new Set(maze.junctions.map((j) => j.id));
  if (!ids.has(maze.puppyStart)) out.push("puppyStart is not a junction");
  if (!ids.has(maze.den)) out.push("den is not a junction");
  if (maze.puppyStart === maze.den) out.push("den equals puppyStart");
  if (out.length > 0) return out;

  // Oracle 1: nearest to origin by squared distance in integer centimetres, ties to smallest id.
  const sq = (j: { x: number; y: number }) => {
    const x = Math.round(j.x * 100);
    const y = Math.round(j.y * 100);
    return x * x + y * y;
  };
  let expectedStart = maze.junctions[0]!;
  for (const j of maze.junctions) {
    const d = sq(j);
    const best = sq(expectedStart);
    if (d < best || (d === best && j.id < expectedStart.id)) expectedStart = j;
  }
  if (maze.puppyStart !== expectedStart.id) {
    out.push(`puppyStart ${maze.puppyStart} != expected ${expectedStart.id}`);
  }

  // Oracle 2: farthest by Floyd-Warshall distance (mm) from the actual puppyStart, ties to smallest id.
  const table = floydWarshallMm(maze);
  let expectedDen: number | undefined;
  let bestDist = -1;
  for (const j of maze.junctions) {
    if (j.id === maze.puppyStart) continue;
    const d = distanceMm(table, maze.puppyStart, j.id);
    if (d > bestDist || (d === bestDist && j.id < (expectedDen ?? Infinity))) {
      bestDist = d;
      expectedDen = j.id;
    }
  }
  if (maze.den !== expectedDen) out.push(`den ${maze.den} != expected ${expectedDen}`);
  return out;
}

// Feature: maze-core, Property 18: Puppy_Start and Den
// Validates: Requirements 10.1, 10.2, 10.3, 10.4
describe("Feature: maze-core, Property 18: Puppy_Start and Den", () => {
  test("synthetic extracts: puppyStart nearest origin, den farthest, distinct", () => {
    fc.assert(
      fc.property(syntheticPresetArb, fc.integer({ min: 0, max: 2 ** 31 - 1 }), (preset, seed) => {
        const result = generateMaze(preset, seed);
        if (!result.ok) {
          expect(result.error.kind).toBe("maze-too-small");
          return;
        }
        expect(violations(result.value)).toEqual([]);
      }),
      PROP_CONFIG,
    );
  });

  test("real Gaslamp preset: puppyStart nearest origin, den farthest, distinct", () => {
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
