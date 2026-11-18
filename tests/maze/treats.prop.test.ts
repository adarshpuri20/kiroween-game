// Feature: maze-core, Property 16: Treat placement formula
// Validates: Requirements 8.1, 8.2, 8.3, 8.4, 8.5, 8.6, 8.7
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { DEFAULT_OPTIONS, generateMaze } from "../../maze";
import type { Maze, Preset } from "../../maze";
import { shadowedCorridors } from "../../maze/shadow";
import { treatDistances } from "../../maze/treats";
import { GASLAMP_PRESET } from "./support/gaslamp";
import { PROP_CONFIG } from "./support/prop-config";
import { syntheticPresetArb } from "./support/synthetic-extract";

const EPS = 1e-9;
const seedArb = fc.integer({ min: 0, max: 4294967295 });

/**
 * Independent oracle in integer millimetres. Returns each expected distance in mm
 * (may end in .5 when the centring offset is half a millimetre).
 */
function oracleMm(lMm: number, sMm: number): number[] {
  if (lMm <= sMm) return [];
  const n = Math.floor(lMm / sMm);
  const first = (lMm - (n - 1) * sMm) / 2;
  return Array.from({ length: n }, (_, k) => first + k * sMm);
}

/** Checks treatDistances(length, spacing) against the integer-mm oracle and the structural rules. */
function checkWholeMm(lMm: number, sMm: number): void {
  const got = treatDistances(lMm / 1000, sMm / 1000);
  const want = oracleMm(lMm, sMm);
  expect(got.length).toBe(want.length);
  if (want.length === 0) return;
  got.forEach((d, k) => {
    // round3 of a value that may sit on a half millimetre: allow half a millimetre.
    expect(Math.abs(d * 1000 - want[k]!)).toBeLessThanOrEqual(0.5 + 1e-6);
  });
  checkStructure(got, lMm / 1000, sMm / 1000);
}

function checkStructure(got: number[], length: number, spacing: number): void {
  if (got.length === 0) return;
  for (const d of got) {
    expect(d).toBeGreaterThan(0);
    expect(d).toBeLessThan(length);
  }
  for (let k = 1; k < got.length; k++) {
    expect(Math.abs(got[k]! - got[k - 1]! - spacing)).toBeLessThanOrEqual(0.001 + EPS);
  }
  for (let k = 0; k < got.length; k++) {
    const mirror = got[got.length - 1 - k]!;
    expect(Math.abs(got[k]! + mirror - length)).toBeLessThanOrEqual(0.001 + EPS);
  }
}

function checkMaze(maze: Maze, spacing: number): void {
  const ids = new Set(maze.corridors.map((c) => c.id));
  const byCorridor = new Map<string, number[]>();
  for (const t of maze.treats) {
    expect(ids.has(t.corridorId)).toBe(true);
    const list = byCorridor.get(t.corridorId) ?? [];
    list.push(t.distance);
    byCorridor.set(t.corridorId, list);
  }
  const shadowed = shadowedCorridors(maze.corridors);
  for (const c of maze.corridors) {
    const actual = byCorridor.get(c.id) ?? [];
    // Shadow rule (characters-feel-world 7.2): a corridor inside a longer corridor's street has no Treats.
    if (shadowed.has(c.id)) {
      expect(actual).toEqual([]);
      continue;
    }
    const lMm = Math.round(c.length * 1000);
    const sMm = Math.round(spacing * 1000);
    const want = oracleMm(lMm, sMm);
    expect(actual.length).toBe(want.length);
    actual.forEach((d, k) => {
      expect(Math.abs(d * 1000 - want[k]!)).toBeLessThanOrEqual(0.5 + 1e-6);
      expect(d).toBeGreaterThan(0);
      expect(d).toBeLessThan(c.length);
    });
    expect(actual).toEqual(treatDistances(c.length, spacing));
  }
  for (let i = 1; i < maze.treats.length; i++) {
    const a = maze.treats[i - 1]!;
    const b = maze.treats[i]!;
    const idOrder = a.corridorId < b.corridorId ? -1 : a.corridorId > b.corridorId ? 1 : 0;
    expect(idOrder).toBeLessThanOrEqual(0);
    if (idOrder === 0) expect(a.distance).toBeLessThanOrEqual(b.distance);
  }
}

function mazeOf(preset: Preset, seed: number, spacing: number): Maze | null {
  const result = generateMaze(preset, seed, { ...DEFAULT_OPTIONS, treatSpacing: spacing });
  // Generation failures (for example too few junctions) are covered by other properties.
  return result.ok ? result.value : null;
}

describe("Property 16: Treat placement formula", () => {
  it("treatDistances matches the integer-mm oracle for whole-millimetre L and S (Validates: Requirements 8.1-8.6)", () => {
    fc.assert(
      // S >= 2 mm: at S = 1 mm the half-millimetre offset rounds the last Treat onto L.
      // At most ~200 Treats per case so the per-Treat expect calls stay fast.
      fc.property(
        fc
          .integer({ min: 2, max: 60000 })
          .chain((sMm) => fc.tuple(fc.integer({ min: 1, max: sMm * 200 }), fc.constant(sMm))),
        ([lMm, sMm]) => {
          checkWholeMm(lMm, sMm);
        },
      ),
      { ...PROP_CONFIG, numRuns: 500 },
    );
  });

  it("treatDistances handles L close to multiples of S, and L <= S (Validates: Requirements 8.1, 8.2)", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 2, max: 30000 }),
        fc.integer({ min: 1, max: 12 }),
        fc.integer({ min: -2, max: 2 }),
        (sMm, m, delta) => {
          const lMm = Math.max(1, sMm * m + delta);
          checkWholeMm(lMm, sMm);
          if (lMm <= sMm) expect(treatDistances(lMm / 1000, sMm / 1000)).toEqual([]);
        },
      ),
      { ...PROP_CONFIG, numRuns: 500 },
    );
  });

  it("treatDistances holds for arbitrary floats (Validates: Requirements 8.1-8.6)", () => {
    fc.assert(
      fc.property(
        fc.double({ min: 0.001, max: 500, noNaN: true }),
        fc.double({ min: 0.5, max: 50, noNaN: true }),
        (length, spacing) => {
          const got = treatDistances(length, spacing);
          if (length <= spacing) {
            expect(got).toEqual([]);
            return;
          }
          // The implementation snaps values within 1e-9 m of a whole millimetre, so at an exact
          // multiple boundary the count may be one more than the raw double division gives.
          const raw = Math.floor(length / spacing);
          expect([raw, raw + 1]).toContain(got.length);
          checkStructure(got, length, spacing);
        },
      ),
      { ...PROP_CONFIG, numRuns: 300 },
    );
  });

  it("synthetic mazes: Treats follow the formula per Corridor (Validates: Requirements 8.1-8.7)", () => {
    fc.assert(
      fc.property(syntheticPresetArb, seedArb, fc.integer({ min: 5, max: 30 }), (preset, seed, spacing) => {
        const maze = mazeOf(preset, seed, spacing);
        if (maze) checkMaze(maze, spacing);
      }),
      { ...PROP_CONFIG, numRuns: 100 },
    );
  });

  it("Gaslamp: Treats follow the formula per Corridor (Validates: Requirements 8.1-8.7)", () => {
    fc.assert(
      fc.property(seedArb, fc.integer({ min: 5, max: 30 }), (seed, spacing) => {
        const maze = mazeOf(GASLAMP_PRESET, seed, spacing);
        expect(maze).not.toBeNull();
        if (maze) {
          expect(maze.treats.length).toBeGreaterThan(0);
          checkMaze(maze, spacing);
        }
      }),
      { ...PROP_CONFIG, numRuns: 20 },
    );
  });
});
