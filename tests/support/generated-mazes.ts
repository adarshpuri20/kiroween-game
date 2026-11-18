// Mazes built by generateMaze (so the shadow rule has run), for the bones-on-the-path properties (P24, P25).
// Test edge only. Gaslamp comes from tests/support/gaslamp.ts; the others come from synthetic presets.
import fc from "fast-check";
import { generateMaze } from "../../maze";
import type { Corridor, Maze } from "../../maze/types";
import { syntheticPresetArb } from "../maze/support/synthetic-extract";

const OPTIONS = { minJunctions: 4, powerUpCount: 2 } as const;

/** A generated maze from a synthetic preset. Extracts that are too small to build are filtered out. */
export const generatedMazeArb: fc.Arbitrary<Maze> = fc
  .record({ preset: syntheticPresetArb, seed: fc.integer({ min: 0, max: 2 ** 31 - 1 }) })
  .map(({ preset, seed }) => generateMaze(preset, seed, OPTIONS))
  .filter((r) => r.ok)
  .map((r) => (r.ok ? r.value : (null as never)));

/** Two fixed generated mazes with treats (fast-check sampling with a fixed seed, so the same two every run). */
export const otherMazes: readonly Maze[] = fc
  .sample(generatedMazeArb, { seed: 24, numRuns: 20 })
  .filter((m) => m.treats.length > 0)
  .slice(0, 2);

/** The corridor with this id. Throws when the maze has none, so a bad treat reference fails loudly. */
export function corridorOf(maze: Maze, id: string): Corridor {
  const c = maze.corridors.find((x) => x.id === id);
  if (!c) throw new Error(`treat references unknown corridor ${id}`);
  return c;
}

/** Distance in metres from point (x, y) to the polyline. */
export function distToPolyline(x: number, y: number, polyline: ReadonlyArray<readonly [number, number]>): number {
  let best = Infinity;
  for (let i = 1; i < polyline.length; i++) {
    const [ax, ay] = polyline[i - 1]!;
    const [bx, by] = polyline[i]!;
    const dx = bx - ax;
    const dy = by - ay;
    const len2 = dx * dx + dy * dy;
    const t = len2 > 0 ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / len2)) : 0;
    best = Math.min(best, Math.hypot(x - (ax + t * dx), y - (ay + t * dy)));
  }
  return best;
}
