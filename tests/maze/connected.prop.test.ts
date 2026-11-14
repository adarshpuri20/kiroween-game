// Feature: maze-core, Property 1: Maze graph is connected
// Validates: Requirements 6.8, 6.9, 6.10, 6.13, 13.1
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { generateMaze } from "../../maze";
import { GASLAMP_PRESET } from "./support/gaslamp";
import { isConnected, reachableFrom } from "./support/maze-checks";
import { PROP_CONFIG } from "./support/prop-config";
import { syntheticPresetArb } from "./support/synthetic-extract";

const seedArb = fc.integer({ min: 0, max: 4294967295 });

describe("Feature: maze-core, Property 1: Maze graph is connected", () => {
  it("synthetic extracts: every generated maze is connected (Validates: Requirements 6.8, 6.9, 6.10, 6.13, 13.1)", () => {
    fc.assert(
      fc.property(syntheticPresetArb, seedArb, (preset, seed) => {
        const result = generateMaze(preset, seed);
        if (!result.ok) {
          // Vacuous for this case, but the only allowed failure is a too-small maze.
          expect(result.error.kind).toBe("maze-too-small");
          return;
        }
        const maze = result.value;
        expect(maze.junctions.length).toBeGreaterThan(0);
        expect(isConnected(maze)).toBe(true);
        expect(reachableFrom(maze, maze.junctions[0]!.id).size).toBe(maze.junctions.length);
      }),
      PROP_CONFIG,
    );
  });

  it("real Gaslamp preset: maze is connected for any seed (Validates: Requirements 6.8, 13.1)", () => {
    fc.assert(
      fc.property(seedArb, (seed) => {
        const result = generateMaze(GASLAMP_PRESET, seed);
        expect(result.ok).toBe(true);
        if (!result.ok) return;
        expect(isConnected(result.value)).toBe(true);
      }),
      { ...PROP_CONFIG, numRuns: 20 },
    );
  });
});
