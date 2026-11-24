// Feature: maze-dual-carriageway-and-wraps, Property 2: Preservation
// Mazes without the bug are unchanged by the fix. Observed on the UNFIXED generator (1.1.0).
// "Non-bug" means: no Carriageway_Pair, no junction pair under 12 m, no unpaired Edge_End
// (tests/maze/support/bug-condition.ts). Bug mazes are skipped; a coverage check makes sure
// enough non-bug mazes were actually exercised.
// Validates: Requirements 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.9, 3.10
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { generateMaze, parseMaze, serializeMaze } from "../../maze/index";
import { isBoundary, halfExtents } from "../../maze/portals";
import { shadowedCorridors } from "../../maze/shadow";
import { treatDistances } from "../../maze/treats";
import type { GeneratorOptions, Maze, Preset } from "../../maze/types";
import { isNonBugMaze } from "./support/bug-condition";
import { deadEnds, distanceMm, floydWarshallMm } from "./support/maze-checks";
import { readGolden, withoutVersionAndSeed } from "./support/preservation-golden";
import { preservationFixtures } from "./support/preservation-fixtures";
import { PROP_CONFIG } from "./support/prop-config";
import { syntheticPresetArb } from "./support/synthetic-extract";

const seedArb = fc.integer({ min: 0, max: 2 ** 32 - 1 });
// Smaller minimums than the defaults so more synthetic extracts produce a maze.
const OPTS: Partial<GeneratorOptions> = { minJunctions: 6, powerUpCount: 2 };
const MERGE_M = 8;
const DEAD_END_M = 40;
const TREAT_SPACING_M = 12;

/** Runs `check` on every generated non-bug maze and returns how many were checked. */
function forNonBugMazes(check: (maze: Maze, preset: Preset, seed: number) => void): number {
  let checked = 0;
  fc.assert(
    fc.property(syntheticPresetArb, seedArb, (preset, seed) => {
      const r = generateMaze(preset, seed, OPTS);
      if (!r.ok || !isNonBugMaze(r.value)) return;
      checked++;
      check(r.value, preset, seed);
    }),
    PROP_CONFIG,
  );
  return checked;
}

const MIN_CHECKED = 5;

describe("Property 2: Preservation of non-bug mazes", () => {
  it("fixed non-bug presets equal their golden for any seed, except generatorVersion and the copied seed (3.1, 3.9)", () => {
    const fixtures = preservationFixtures();
    fc.assert(
      fc.property(fc.constantFrom(...fixtures), seedArb, (f, seed) => {
        const r = generateMaze(f.preset, seed, f.options);
        expect(r.ok).toBe(true);
        if (!r.ok) return;
        expect(withoutVersionAndSeed(serializeMaze(r.value))).toBe(withoutVersionAndSeed(readGolden(f.golden)));
        expect(r.value.seed).toBe(seed);
      }),
      PROP_CONFIG,
    );
  });

  it("8 m merge: no two junctions are closer than 8 m (3.3)", () => {
    const n = forNonBugMazes((maze) => {
      for (let i = 0; i < maze.junctions.length; i++) {
        for (let j = i + 1; j < maze.junctions.length; j++) {
          const p = maze.junctions[i]!;
          const q = maze.junctions[j]!;
          expect(Math.hypot(p.x - q.x, p.y - q.y)).toBeGreaterThanOrEqual(MERGE_M - 0.02);
        }
      }
    });
    expect(n).toBeGreaterThanOrEqual(MIN_CHECKED);
  });

  it("40 m dead-end threshold: a dead end shorter than 40 m starts at a boundary stub (3.4)", () => {
    const n = forNonBugMazes((maze) => {
      const { halfW, halfH } = halfExtents(maze.bbox);
      const byId = new Map(maze.junctions.map((j) => [j.id, j]));
      for (const d of deadEnds(maze)) {
        if (d.lengthMm >= DEAD_END_M * 1000 - 5) continue;
        expect(isBoundary(halfW, halfH, byId.get(d.junctionId)!), `dead end at ${d.junctionId}`).toBe(true);
      }
    });
    expect(n).toBeGreaterThanOrEqual(MIN_CHECKED);
  });

  it("12 m treat spacing: treats follow the formula on every unshadowed corridor (3.5)", () => {
    const n = forNonBugMazes((maze) => {
      const shadowed = shadowedCorridors(maze.corridors);
      const byCorridor = new Map<string, number[]>();
      for (const t of maze.treats) byCorridor.set(t.corridorId, [...(byCorridor.get(t.corridorId) ?? []), t.distance]);
      for (const c of maze.corridors) {
        const got = byCorridor.get(c.id) ?? [];
        if (shadowed.has(c.id)) {
          expect(got).toEqual([]);
          continue;
        }
        expect(got).toEqual(treatDistances(c.length, TREAT_SPACING_M));
        for (let k = 1; k < got.length; k++) {
          expect(Math.abs(got[k]! - got[k - 1]! - TREAT_SPACING_M)).toBeLessThanOrEqual(0.0011);
        }
      }
    });
    expect(n).toBeGreaterThanOrEqual(MIN_CHECKED);
  });

  it("same start and den: start nearest the origin, den farthest from start (3.6)", () => {
    const n = forNonBugMazes((maze) => {
      const sq = (j: { x: number; y: number }) => Math.round(j.x * 100) ** 2 + Math.round(j.y * 100) ** 2;
      let start = maze.junctions[0]!;
      for (const j of maze.junctions) {
        if (sq(j) < sq(start) || (sq(j) === sq(start) && j.id < start.id)) start = j;
      }
      expect(maze.puppyStart).toBe(start.id);
      const table = floydWarshallMm(maze);
      let den = -1;
      let best = -1;
      for (const j of maze.junctions) {
        if (j.id === maze.puppyStart) continue;
        const d = distanceMm(table, maze.puppyStart, j.id);
        if (d > best || (d === best && j.id < den)) {
          best = d;
          den = j.id;
        }
      }
      expect(maze.den).toBe(den);
    });
    expect(n).toBeGreaterThanOrEqual(MIN_CHECKED);
  });

  it("determinism: repeated and cloned runs give identical text (3.10)", () => {
    const n = forNonBugMazes((maze, preset, seed) => {
      const text = serializeMaze(maze);
      for (const p of [preset, structuredClone(preset)]) {
        const again = generateMaze(p, seed, OPTS);
        expect(again.ok && serializeMaze(again.value)).toBe(text);
      }
    });
    expect(n).toBeGreaterThanOrEqual(MIN_CHECKED);
  });

  it("parseMaze(serializeMaze(m)) equals m and re-serialises to the same text (3.2)", () => {
    const n = forNonBugMazes((maze) => {
      const text = serializeMaze(maze);
      const parsed = parseMaze(text);
      expect(parsed.ok).toBe(true);
      if (!parsed.ok) return;
      expect(parsed.value).toEqual(maze);
      expect(serializeMaze(parsed.value)).toBe(text);
    });
    expect(n).toBeGreaterThanOrEqual(MIN_CHECKED);
  });
});
