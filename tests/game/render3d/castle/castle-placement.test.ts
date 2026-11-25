// characters-feel-world task 2.1 (Requirement 18): castle placement on Gaslamp and two synthetic mazes.
// **Validates: Requirements 18.1, 18.2, 18.3, 18.8, 18.9, 18.10, 18.11**
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { propConfig } from "../../../support/prop-config";
import { castlePlacement, castleScale, CASTLE_Y_M, LEAP_HOP_M, type SlabBox } from "../../../../game/render3d/castle/castle-placement";
import { buildScene } from "../../../../game/render3d/scene";
import { toScene } from "../../../../game/render3d/world";
import type { Maze } from "../../../../maze/types";
import { gaslampAvailable, gaslampMaze, gaslampName } from "../../../support/gaslamp";
import { buildSyntheticMaze, syntheticParamsArb } from "../../../support/synthetic-maze";
import { syntheticCity } from "../../../support/synthetic-city";

const outside = (b: SlabBox, p: { x: number; z: number }): boolean =>
  p.x < b.minX || p.x > b.maxX || p.z < b.minZ || p.z > b.maxZ;

/** Half-width of the keep (30 m square) at scale 1: the part of the castle whose plan footprint Property 12 checks. */
const KEEP_HALF_M = 15;

/** B3 (gate H): west when the den is left of the slab centre, else east; x = edge -/+ 20 s; z a quarter down; y 94. */
function expectB3(maze: Maze, slabBox: SlabBox): void {
  const a = castlePlacement(maze, slabBox, 7);
  const den = maze.junctions.find((j) => j.id === maze.den)!;
  const west = toScene(den.x, den.y).x < (slabBox.minX + slabBox.maxX) / 2;
  const s = castleScale(slabBox);
  expect(a.scale).toBe(s);
  expect(a.position.x).toBeCloseTo(west ? slabBox.minX - 20 * s : slabBox.maxX + 20 * s, 9);
  expect(a.position.z).toBeCloseTo(slabBox.minZ + 0.25 * (slabBox.maxZ - slabBox.minZ), 9);
  expect(a.position.y).toBe(94);
  // Keep footprint (scaled) is clear of the slab box in plan.
  const keepInner = west ? a.position.x + KEEP_HALF_M * s : a.position.x - KEEP_HALF_M * s;
  expect(west ? keepInner < slabBox.minX : keepInner > slabBox.maxX).toBe(true);
}

function check(maze: Maze, label: string, slabBox: SlabBox): void {
  const a = castlePlacement(maze, slabBox, 7);
  const b = castlePlacement(maze, slabBox, 7);
  console.log(`CASTLE ${label}: position=${JSON.stringify(a.position)} scale=${a.scale} leapHeight=${a.leapHeight} slab=${JSON.stringify(slabBox)}`);
  expect(a).toEqual(b);
  expect(castlePlacement(maze, slabBox, 99999)).toEqual(a); // no seed dependence
  expect(a.position.y).toBeGreaterThanOrEqual(90);
  expect(a.position.y).toBe(CASTLE_Y_M);
  expect(outside(slabBox, a.position)).toBe(true);
  const den = maze.junctions.find((j) => j.id === maze.den)!;
  expect(a.denEntryScene).toEqual(toScene(den.x, den.y));
  expect(a.leapHeight).toBeCloseTo(a.position.y + LEAP_HOP_M * a.scale, 9);
  expectB3(maze, slabBox);
}

describe("castlePlacement", () => {
  it(gaslampName("Gaslamp (live buildScene slab box): off-slab, y >= 90, den entry matches maze.den"), () => {
    if (!gaslampAvailable || !gaslampMaze) return;
    const scene = buildScene(gaslampMaze);
    check(gaslampMaze, "gaslamp", scene.slabBox);
    // The den sits on the west edge: the castle must lie west of the slab.
    const p = castlePlacement(gaslampMaze, scene.slabBox, 7);
    expect(p.position.x).toBeLessThan(scene.slabBox.minX);
    // Gate H: scale exactly 1, apex 94 + 40, x exactly 20 m west of the edge.
    expect(p.scale).toBe(1);
    expect(p.leapHeight).toBe(134);
    expect(p.position.x).toBeCloseTo(scene.slabBox.minX - 20, 9);
    expect(scene.data.castle).toEqual(p);
  });

  it("west when the den is left of the slab centre, east otherwise (same slab box, den moved)", () => {
    const base = buildSyntheticMaze({ cols: 4, rows: 5, spacing: 40, seed: 11 });
    const xs = base.junctions.map((j) => toScene(j.x, j.y).x);
    const lo = Math.min(...xs);
    const hi = Math.max(...xs);
    const box: SlabBox = { minX: lo - 10, maxX: hi + 10, minZ: -150, maxZ: 50 };
    const left = base.junctions.find((j) => toScene(j.x, j.y).x === lo)!;
    const right = base.junctions.find((j) => toScene(j.x, j.y).x === hi)!;
    const s = castleScale(box);
    expect(castlePlacement({ ...base, den: left.id }, box, 1).position.x).toBeCloseTo(box.minX - 20 * s, 9);
    expect(castlePlacement({ ...base, den: right.id }, box, 1).position.x).toBeCloseTo(box.maxX + 20 * s, 9);
  });

  it("castle scale: 1 at and above the reference side, clamped to [0.25, 1], monotone in the slab size", () => {
    const sq = (side: number): SlabBox => ({ minX: 0, maxX: side, minZ: 0, maxZ: side });
    expect(castleScale(sq(600))).toBe(1);
    expect(castleScale(sq(5000))).toBe(1);
    expect(castleScale(sq(300))).toBeCloseTo(0.5, 12);
    expect(castleScale(sq(10))).toBe(0.25);
    expect(castleScale({ minX: 0, maxX: NaN, minZ: 0, maxZ: 1 })).toBe(1);
  });

  for (const params of [
    { cols: 4, rows: 5, spacing: 40, seed: 11 },
    { cols: 6, rows: 3, spacing: 25, seed: 4242 },
  ]) {
    it(`synthetic ${params.cols}x${params.rows}: off-slab, y >= 90, den entry matches maze.den`, () => {
      const maze = buildSyntheticMaze(params);
      const scene = buildScene(maze, syntheticCity(maze));
      check(maze, `synthetic-${params.cols}x${params.rows}`, scene.slabBox);
    });
  }

  it("a maze with no junctions gets the default sky position above the slab centre", () => {
    const maze = { ...buildSyntheticMaze({ cols: 3, rows: 3, spacing: 20, seed: 1 }), junctions: [] };
    const box: SlabBox = { minX: -10, maxX: 30, minZ: -50, maxZ: 10 };
    const p = castlePlacement(maze, box, 3);
    expect(p.position).toEqual({ x: 10, y: CASTLE_Y_M, z: -20 });
    expect(p.leapHeight).toBeCloseTo(CASTLE_Y_M + LEAP_HOP_M * p.scale, 9);
  });
});

// characters-feel-world task 2.2, Property 12.
// **Validates: Requirements 18.2, 18.3**
describe("castlePlacement property", () => {
  const PROP = "Feature: characters-feel-world, Property 12: castle is off-slab for any valid maze";
  const seedArb = fc.integer({ min: 0, max: 2 ** 32 - 1 });
  const num = (min: number, max: number) => fc.double({ min, max, noNaN: true, noDefaultInfinity: true });
  // Any box with positive width and depth, anywhere in Scene_Space (the den may lie inside, on an edge or outside it).
  const boxArb: fc.Arbitrary<SlabBox> = fc
    .record({ cx: num(-500, 500), cz: num(-500, 500), w: num(1, 800), d: num(1, 800) })
    .map(({ cx, cz, w, d }) => ({ minX: cx - w / 2, maxX: cx + w / 2, minZ: cz - d / 2, maxZ: cz + d / 2 }));
  // A synthetic maze with the den moved to any junction (corners, edges and the interior all occur).
  const mazeArb: fc.Arbitrary<Maze> = fc
    .tuple(syntheticParamsArb, fc.nat())
    .map(([params, pick]) => {
      const maze = buildSyntheticMaze(params);
      return { ...maze, den: maze.junctions[pick % maze.junctions.length]!.id };
    });

  it("is outside the slab box for any synthetic maze, slab box, den junction and seed", () => {
    fc.assert(
      fc.property(mazeArb, boxArb, seedArb, (maze, box, seed) => {
        const p = castlePlacement(maze, box, seed);
        const inner = p.position.x < (box.minX + box.maxX) / 2 ? p.position.x + KEEP_HALF_M * p.scale : p.position.x - KEEP_HALF_M * p.scale;
        const keepClear = p.position.x < box.minX ? inner < box.minX : inner > box.maxX;
        return outside(box, p.position) && p.position.y === CASTLE_Y_M && keepClear && p.scale <= 1 && p.scale >= 0.25;
      }),
      propConfig(PROP),
    );
  });

  it("is outside the slab box when the box comes from buildScene and the den is any junction", () => {
    fc.assert(
      fc.property(syntheticParamsArb, fc.nat(), seedArb, (params, pick, seed) => {
        const base = buildSyntheticMaze(params);
        const maze = { ...base, den: base.junctions[pick % base.junctions.length]!.id };
        const box = buildScene(maze, syntheticCity(maze)).slabBox;
        return outside(box, castlePlacement(maze, box, seed).position);
      }),
      // Each run builds a full scene (about 0.35 s), so this live-path variant uses 20 runs; the 100-run property above is the main one.
      { ...propConfig(PROP), numRuns: 20 },
    );
  });

  it(gaslampName("Gaslamp (fixed case): outside the slab box for any seed"), () => {
    if (!gaslampAvailable || !gaslampMaze) return;
    const box = buildScene(gaslampMaze).slabBox;
    fc.assert(
      fc.property(seedArb, (seed) => outside(box, castlePlacement(gaslampMaze!, box, seed).position)),
      propConfig(PROP),
    );
  });
});
