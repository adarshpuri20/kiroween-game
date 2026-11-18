import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { generateMaze, parseMaze, serializeMaze } from "../../maze/index";
import type { Maze, Preset } from "../../maze/types";
import { GASLAMP_PRESET } from "./support/gaslamp";
import { PROP_CONFIG } from "./support/prop-config";
import { syntheticPresetArb } from "./support/synthetic-extract";

// Feature: maze-core, Property 7: Serialisation round trip
// Validates: Requirements 12.3, 12.4, 12.5, 12.12, 13.6

const seedArb = fc.integer({ min: 0, max: 0xffffffff });

/** Copy of the maze with every array reversed and object keys in reverse order. */
function shuffled(m: Maze): Maze {
  const rev = <T extends object>(o: T): T =>
    Object.fromEntries(Object.entries(o).reverse()) as T;
  return rev({
    ...m,
    bbox: rev(m.bbox),
    origin: rev(m.origin),
    junctions: [...m.junctions].reverse().map(rev),
    corridors: [...m.corridors].reverse().map((c) => rev({ ...c })),
    treats: [...m.treats].reverse().map(rev),
    powerUps: [...m.powerUps].reverse().map(rev),
    ...(m.portals ? { portals: [...m.portals].reverse().map(rev) } : {}),
  });
}

function checkRoundTrip(preset: Preset, seed: number): void {
  const r = generateMaze(preset, seed);
  if (!r.ok) {
    expect(["invalid-seed", "maze-too-small"]).toContain(r.error.kind);
    return;
  }
  const maze = r.value;
  const text = serializeMaze(maze);
  const parsed = parseMaze(text);
  expect(parsed.ok).toBe(true);
  if (!parsed.ok) return;
  expect(parsed.value).toEqual(maze);
  expect(parsed.value.neighbourhoodId).toBe(maze.neighbourhoodId);
  expect(serializeMaze(parsed.value)).toBe(text);
  expect(serializeMaze(shuffled(maze))).toBe(text);
}

describe("Property 7: Serialisation round trip", () => {
  it("holds on synthetic extracts", () => {
    fc.assert(
      fc.property(syntheticPresetArb, seedArb, (preset, seed) => {
        checkRoundTrip(preset, seed);
      }),
      PROP_CONFIG,
    );
  });

  it("holds on the real Gaslamp preset", () => {
    fc.assert(
      fc.property(seedArb, (seed) => {
        checkRoundTrip(GASLAMP_PRESET, seed);
      }),
      { ...PROP_CONFIG, numRuns: 20 },
    );
  });
});
