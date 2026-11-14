import { describe, expect, test } from "vitest";
import fc from "fast-check";
import { generateMaze } from "../../maze/index";
import type { Maze } from "../../maze/types";
import { syntheticPresetArb } from "./support/synthetic-extract";
import { GASLAMP_PRESET } from "./support/gaslamp";
import { PROP_CONFIG } from "./support/prop-config";

const EPS = 1e-9;

function isCentiMultiple(v: number): boolean {
  return Number.isFinite(v) && !Object.is(v, -0) && Math.round(v * 100) / 100 === v;
}

function isMilliMultiple(v: number): boolean {
  return Number.isFinite(v) && !Object.is(v, -0) && Math.abs(v * 1000 - Math.round(v * 1000)) < 1e-6;
}

/** Returns a list of geometry violations (empty when the property holds). */
function violations(maze: Maze): string[] {
  const out: string[] = [];
  const junctions = new Map(maze.junctions.map((j) => [j.id, j]));
  for (const j of maze.junctions) {
    if (!isCentiMultiple(j.x) || !isCentiMultiple(j.y)) out.push(`junction ${j.id} coordinate not 0.01 multiple`);
  }
  for (const c of maze.corridors) {
    if (!isMilliMultiple(c.length)) out.push(`corridor ${c.id} length ${c.length} not 0.001 multiple`);
    if (c.from > c.to) out.push(`corridor ${c.id} runs high-to-low`);
    let sum = 0;
    for (let i = 0; i < c.polyline.length; i++) {
      const [x, y] = c.polyline[i]!;
      if (!isCentiMultiple(x) || !isCentiMultiple(y)) out.push(`corridor ${c.id} point ${i} not 0.01 multiple`);
      if (i > 0) {
        const [px, py] = c.polyline[i - 1]!;
        sum += Math.hypot(x - px, y - py);
      }
    }
    if (Math.abs(c.length - sum) > 0.001 + EPS) out.push(`corridor ${c.id} length ${c.length} vs segment sum ${sum}`);
    const a = junctions.get(c.from);
    const b = junctions.get(c.to);
    const first = c.polyline[0];
    const last = c.polyline[c.polyline.length - 1];
    if (a === undefined || b === undefined || first === undefined || last === undefined) {
      out.push(`corridor ${c.id} missing endpoint data`);
      continue;
    }
    if (first[0] !== a.x || first[1] !== a.y) out.push(`corridor ${c.id} polyline start != from junction`);
    if (last[0] !== b.x || last[1] !== b.y) out.push(`corridor ${c.id} polyline end != to junction`);
  }
  for (const t of maze.treats) {
    if (!isMilliMultiple(t.distance)) out.push(`treat distance ${t.distance} not 0.001 multiple`);
  }
  return out;
}

// Feature: maze-core, Property 13: Corridor geometry and rounding
// Validates: Requirements 5.7, 5.8, 7.3, 7.5, 7.6
describe("Feature: maze-core, Property 13: Corridor geometry and rounding", () => {
  test("synthetic extracts: coordinates, lengths, endpoints and ordering hold", () => {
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

  test("real Gaslamp preset: coordinates, lengths, endpoints and ordering hold", () => {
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
