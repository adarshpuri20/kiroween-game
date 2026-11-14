// Feature: maze-core, Property 12: Clipping keeps everything inside the Bbox
// Validates: Requirements 1.4, 4.1, 4.2
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { generateMaze } from "../../maze";
import { makeProjection } from "../../maze/projection";
import type { Maze, Preset } from "../../maze/types";
import { GASLAMP_PRESET } from "./support/gaslamp";
import { PROP_CONFIG } from "./support/prop-config";
import { syntheticPresetArb } from "./support/synthetic-extract";

const seedArb = fc.integer({ min: 0, max: 4294967295 });
const TOL = 0.01 + 1e-9; // rounding tolerance in metres

function checkInsideBbox(preset: Preset, maze: Maze): void {
  const { bbox } = preset;
  expect(maze.bbox).toEqual(bbox);

  const proj = makeProjection(bbox);
  const sw = proj.project(bbox.south, bbox.west);
  const ne = proj.project(bbox.north, bbox.east);
  const inside = (x: number, y: number): boolean =>
    x >= sw.x - TOL && x <= ne.x + TOL && y >= sw.y - TOL && y <= ne.y + TOL;

  // Input nodes that lie inside the Bbox, by ID and by projected position.
  const insideIds = new Set<number>();
  const insidePositions: { x: number; y: number }[] = [];
  for (const n of preset.extract.nodes) {
    if (typeof n.lat !== "number" || typeof n.lon !== "number") continue;
    if (n.lat < bbox.south || n.lat > bbox.north || n.lon < bbox.west || n.lon > bbox.east) continue;
    insideIds.add(n.id);
    insidePositions.push(proj.project(n.lat, n.lon));
  }
  const fromInputNode = (x: number, y: number): boolean =>
    insidePositions.some((p) => Math.abs(p.x - x) <= TOL && Math.abs(p.y - y) <= TOL);

  for (const j of maze.junctions) {
    expect(inside(j.x, j.y), `junction ${j.id} outside Bbox`).toBe(true);
    expect(insideIds.has(j.id), `junction ${j.id} is not an inside input node`).toBe(true);
  }
  for (const c of maze.corridors) {
    for (const [i, [x, y]] of c.polyline.entries()) {
      expect(inside(x, y), `corridor ${c.id} vertex ${i} outside Bbox`).toBe(true);
      expect(fromInputNode(x, y), `corridor ${c.id} vertex ${i} not from an inside input node`).toBe(true);
    }
  }
}

describe("Feature: maze-core, Property 12: Clipping keeps everything inside the Bbox", () => {
  it("synthetic extracts: all junctions and vertices lie inside the Bbox (Validates: Requirements 1.4, 4.1, 4.2)", () => {
    fc.assert(
      fc.property(syntheticPresetArb, seedArb, (preset, seed) => {
        const result = generateMaze(preset, seed);
        if (!result.ok) {
          expect(result.error.kind).toBe("maze-too-small");
          return;
        }
        checkInsideBbox(preset, result.value);
      }),
      PROP_CONFIG,
    );
  });

  it("real Gaslamp preset: all junctions and vertices lie inside the Bbox (Validates: Requirements 1.4, 4.1, 4.2)", () => {
    fc.assert(
      fc.property(seedArb, (seed) => {
        const result = generateMaze(GASLAMP_PRESET, seed);
        expect(result.ok).toBe(true);
        if (!result.ok) return;
        checkInsideBbox(GASLAMP_PRESET, result.value);
      }),
      { ...PROP_CONFIG, numRuns: 20 },
    );
  });
});
