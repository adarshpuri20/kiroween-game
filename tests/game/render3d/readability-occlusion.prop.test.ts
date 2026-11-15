// Feature: visual-gothic-tracking (was render-3d-readability Property 7): every building that hides a street
// sample is in the occluder set that drives See_Through_Fade. Heights are no longer limited to keep streets
// visible, so "no hidden street point" no longer holds. The occluder set is a stub until task 6.1.
// **Validates: Requirements 3.5, 3.9**
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { Maze } from "../../../maze/types";
import { MAX_HEIGHT } from "../../../game/render3d/city/max-height";
import { gaslampAvailable, gaslampMaze, gaslampName } from "../../support/gaslamp";
import { propConfig } from "../../support/prop-config";
import { syntheticParamsArb, buildSyntheticMaze } from "../../support/synthetic-maze";
import { BUCKET, blocked, firstHidden, hits, indexBoxes, prepareCity, type Box } from "../../support/occlusion";

// The real buildings file is not committed yet, so the footprints are synthetic blocks pushed through the
// production pipeline (clipAll, clampHeight, buildCity). Task 17.1 repeats the check on real footprints.
const MAX_BUILDING_HEIGHT = 9; // roof height of the hand-made boxes below
const GASLAMP_SEEDS = 4;
const COMPARE_RUNS = 200;

const coord = fc.integer({ min: 0, max: 30000 }).map((n) => n / 100);
const polylineArb = fc.array(fc.tuple(coord, coord), { minLength: 2, maxLength: 5 });
const diagonalMazeArb = fc
  .record({
    seed: fc.integer({ min: 0, max: 0x7fffffff }),
    polylines: fc.array(polylineArb, { minLength: 1, maxLength: 4 }),
  })
  .map(
    ({ seed, polylines }) =>
      ({
        seed,
        junctions: [],
        corridors: polylines.map((polyline, i) => ({ id: `c${i}`, from: 0, to: 0, length: 1, polyline })),
        treats: [],
        powerUps: [],
      }) as unknown as Maze,
  );
const gridMazeArb = fc
  .tuple(syntheticParamsArb, fc.integer({ min: 0, max: 0x7fffffff }))
  .map(([params, seed]) => ({ ...buildSyntheticMaze({ ...params, spacing: Math.max(params.spacing, 20) }), seed }));

/**
 * Reference copy of the old lookup: walk the part of the segment below the tallest roof in 8 m steps,
 * gather the 3x3 neighbourhood of 32 m buckets (string keys, a Set) at each step, slab-test the candidates.
 */
function oldBlocked(boxes: readonly Box[], sample: readonly number[], from: readonly number[]): boolean {
  const index = new Map<string, Box[]>();
  for (const b of boxes) {
    const key = `${Math.floor(b.x0 / BUCKET)},${Math.floor(b.z0 / BUCKET)}`;
    index.set(key, [...(index.get(key) ?? []), b]);
  }
  const top = Math.min(1, MAX_HEIGHT / (from[1] as number));
  const end = [0, 1, 2].map((k) => (sample[k] as number) + ((from[k] as number) - (sample[k] as number)) * top);
  const length = Math.hypot((end[0] as number) - (sample[0] as number), (end[2] as number) - (sample[2] as number));
  const steps = Math.max(1, Math.ceil(length / 8));
  const seen = new Set<Box>();
  for (let s = 0; s <= steps; s++) {
    const px = (sample[0] as number) + (((end[0] as number) - (sample[0] as number)) * s) / steps;
    const pz = (sample[2] as number) + (((end[2] as number) - (sample[2] as number)) * s) / steps;
    const bx = Math.floor(px / BUCKET);
    const bz = Math.floor(pz / BUCKET);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const b of index.get(`${bx + i},${bz + j}`) ?? []) seen.add(b);
  }
  const tipped = [end[0] as number, Math.min(MAX_HEIGHT, from[1] as number), end[2] as number];
  for (const b of seen) if (hits(b, sample, tipped)) return true;
  return false;
}

const boxArb: fc.Arbitrary<Box> = fc
  .record({
    x: fc.integer({ min: -100, max: 1000 }).map((n) => n / 4),
    z: fc.integer({ min: -100, max: 1000 }).map((n) => n / 4),
    w: fc.integer({ min: 8, max: 24 }).map((n) => n / 2),
    d: fc.integer({ min: 8, max: 24 }).map((n) => n / 2),
    h: fc.integer({ min: 3, max: 9 }),
  })
  .map(({ x, z, w, d, h }) => ({ x0: x, x1: x + w, z0: z, z1: z + d, h }));
// A sample on the ground and a camera point up and (usually) south of it, like the fitted cameras.
const rayArb = fc.record({
  sx: fc.integer({ min: 0, max: 1000 }).map((n) => n / 4),
  sz: fc.integer({ min: 0, max: 1000 }).map((n) => n / 4),
  dx: fc.integer({ min: -400, max: 400 }).map((n) => n / 4),
  dz: fc.integer({ min: -100, max: 1200 }).map((n) => n / 4),
  y: fc.integer({ min: 40, max: 1200 }).map((n) => n / 4),
});

describe("Occlusion: every hiding building is in the occluder set", () => {
  it("the slab test detects a box in the way (guards against a vacuous test)", () => {
    const box: Box = { x0: -2, x1: 2, z0: 4, z1: 8, h: 9 };
    const index = indexBoxes([box]);
    expect(blocked(index, [0, 0, 0], [0, 100, 100])).toBe(true);
    expect(blocked(index, [30, 0, 0], [30, 100, 100])).toBe(false);
  });

  it("a building placed on a sample's line of sight hides it; boxes outside the segment's bounding box do not", () => {
    const sample = [0, 0, 0];
    const camera = [0, 100, 100]; // up and south of the sample, like a fitted camera
    // The ray climbs 1 m per metre south, so it is below a 9 m roof only for z < 9.
    const onRay: Box = { x0: -3, x1: 3, z0: 4, z1: 8, h: MAX_BUILDING_HEIGHT };
    const besideRay: Box = { x0: 40, x1: 46, z0: 4, z1: 8, h: MAX_BUILDING_HEIGHT };
    const pastRoofLevel: Box = { x0: -3, x1: 3, z0: 20, z1: 26, h: MAX_BUILDING_HEIGHT };
    const behindSample: Box = { x0: -3, x1: 3, z0: -30, z1: -24, h: MAX_BUILDING_HEIGHT };
    expect(blocked(indexBoxes([onRay]), sample, camera)).toBe(true);
    expect(blocked(indexBoxes([besideRay, pastRoofLevel, behindSample]), sample, camera)).toBe(false);
    expect(blocked(indexBoxes([besideRay, pastRoofLevel, behindSample, onRay]), sample, camera)).toBe(true);
    // A box too low for the ray at its position does not hide the sample.
    expect(blocked(indexBoxes([{ ...onRay, h: 1 }]), sample, camera)).toBe(false);
  });

  it("the bucket lookup finds every box the old lookup found, and matches a brute-force check of all boxes", () => {
    let oldHits = 0;
    let newHits = 0;
    fc.assert(
      fc.property(fc.array(boxArb, { minLength: 1, maxLength: 40 }), rayArb, (boxes, r) => {
        const sample = [r.sx, 0, r.sz];
        const from = [r.sx + r.dx, r.y, r.sz + r.dz];
        const oldVerdict = oldBlocked(boxes, sample, from);
        const newVerdict = blocked(indexBoxes(boxes), sample, from);
        const exact = boxes.some((b) => hits(b, sample, from));
        if (oldVerdict) oldHits++;
        if (newVerdict) newHits++;
        return (!oldVerdict || newVerdict) && newVerdict === exact;
      }),
      { ...propConfig("old versus new lookup"), numRuns: COMPARE_RUNS, seed: 20261114 },
    );
    // Not vacuous: the fixed seed produces hits for the old lookup and for the new one.
    expect(oldHits).toBeGreaterThan(0);
    expect(newHits).toBeGreaterThanOrEqual(oldHits);
  });

  it("synthetic and diagonal mazes: every building hiding a sample from a fitted camera is in the occluder set", () => {
    fc.assert(
      fc.property(fc.oneof(gridMazeArb, diagonalMazeArb), (maze) => {
        const hidden = firstHidden(maze);
        if (hidden !== null) throw new Error(hidden);
        return true;
      }),
      // Each run builds a whole city and checks every target at 6 viewports with 10 drift variants each.
      { ...propConfig("occlusion synthetic"), numRuns: 25 },
    );
  });

  it.skipIf(!gaslampAvailable)(gaslampName("Gaslamp: every hiding building is in the occluder set for any building seed"), () => {
    if (gaslampMaze === null) return;
    const base = gaslampMaze;
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 0x7fffffff }), (seed) => {
        const maze = { ...base, seed };
        const hidden = firstHidden(maze, prepareCity(maze));
        if (hidden !== null) throw new Error(hidden);
        return true;
      }),
      // The seed sets every raw height, so the city is rebuilt per seed (clip, caps, facades). Seeds are
      // kept at GASLAMP_SEEDS because each run builds the whole city; every run still checks every
      // centreline sample and junction against the fitted camera at five viewports with all drift variants.
      { ...propConfig("occlusion gaslamp"), numRuns: GASLAMP_SEEDS },
    );
  }, 120_000);
});
