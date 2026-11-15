// Task 13.4: tree placement, geometry, sway and the instanced mesh.
// Properties 21 and 22 are written in task 13.5; these are the unit and light property checks for 13.4.
// **Validates: Requirements 12.2, 12.3, 12.4, 12.5, 12.6, 12.7, 12.8, 17.3**
import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { Maze } from "../../../../maze/types";
import { MAIN, AO, BLOOM, OCCLUDER } from "../../../../game/render3d/pipeline/layers";
import { distanceToSegment, pointInRing } from "../../../../game/render3d/city/ring";
import type { Point, Ring } from "../../../../game/render3d/city/ring";
import {
  buildTreeGeometryData, createTreeMesh, setTreeSway, TREE_TRIANGLES,
} from "../../../../game/render3d/city/tree-mesh";
import {
  placeTrees, selectTrees, treeSway, TREE_EXCLUDE_REACH_M, TREE_JUNCTION_CLEAR_M, TREE_SPACING_M,
} from "../../../../game/render3d/city/trees";

import { KERB_OUTER_M, WALK_OUTER_M } from "../../../../game/render3d/city/street-corners";

type M = Pick<Maze, "corridors" | "junctions">;

function maze(polyline: [number, number][]): M {
  const a = polyline[0]!;
  const b = polyline[polyline.length - 1]!;
  return {
    junctions: [{ id: 0, x: a[0], y: a[1] }, { id: 1, x: b[0], y: b[1] }],
    corridors: [{ id: "c0", from: 0, to: 1, length: 0, polyline }] as unknown as Maze["corridors"],
  };
}

const LONG = maze([[0, 0], [300, 0]]);
const square = (x: number, y: number, s: number): Ring => [[x, y], [x + s, y], [x + s, y + s], [x, y + s]];

function distToCentre(m: M, p: Point): number {
  let best = Infinity;
  for (const c of m.corridors) {
    for (let i = 0; i + 1 < c.polyline.length; i++) {
      best = Math.min(best, distanceToSegment(p, c.polyline[i] as Point, c.polyline[i + 1] as Point));
    }
  }
  return best;
}

describe("placeTrees", () => {
  it("lines a street with trees every 24 m on alternating sides, outside the carriageway and kerbs", () => {
    const trees = placeTrees(LONG, [], [], 7);
    expect(trees.length).toBeGreaterThan(5);
    for (const t of trees) {
      expect(distToCentre(LONG, [t.x, t.y])).toBeGreaterThanOrEqual(KERB_OUTER_M);
      expect(distToCentre(LONG, [t.x, t.y])).toBeLessThanOrEqual(WALK_OUTER_M);
      expect(Math.hypot(t.x, t.y)).toBeGreaterThanOrEqual(TREE_JUNCTION_CLEAR_M);
      expect(Math.hypot(t.x - 300, t.y)).toBeGreaterThanOrEqual(TREE_JUNCTION_CLEAR_M);
    }
    const sides = trees.map((t) => Math.sign(t.y));
    sides.slice(1).forEach((s, i) => expect(s).toBe(-sides[i]!));
    const xs = trees.map((t) => t.x);
    xs.slice(1).forEach((x, i) => expect(x - xs[i]!).toBeCloseTo(TREE_SPACING_M, 6));
  });

  it("skips positions inside a footprint", () => {
    const all = placeTrees(LONG, [], [], 7);
    const victim = all[3]!;
    const foot = square(victim.x - 2, victim.y - 2, 4);
    const some = placeTrees(LONG, [foot], [], 7);
    expect(some.length).toBe(all.length - 1);
    for (const t of some) expect(pointInRing([t.x, t.y], foot)).toBe(false);
  });

  it("adds a seeded lattice inside a park, 2 m from its edge and off the street", () => {
    const park = square(40, 30, 60);
    const trees = placeTrees(LONG, [], [park], 3).filter((t) => t.inPark);
    expect(trees.length).toBeGreaterThan(10);
    for (const t of trees) {
      expect(pointInRing([t.x, t.y], park)).toBe(true);
      expect(t.x).toBeGreaterThanOrEqual(42);
      expect(t.x).toBeLessThanOrEqual(98);
    }
  });

  it("still places trees with no city and is deterministic", () => {
    expect(placeTrees(LONG, [], [], 5)).toEqual(placeTrees(LONG, [], [], 5));
    expect(placeTrees(LONG, [], [], 5)).not.toEqual(placeTrees(LONG, [], [], 6));
  });

  it("keeps a subset for a smaller treeScale (property)", () => {
    const trees = placeTrees(LONG, [], [square(40, 30, 60)], 11);
    fc.assert(
      fc.property(fc.double({ min: 0, max: 1, noNaN: true }), fc.double({ min: 0, max: 1, noNaN: true }), (a, b) => {
        const [lo, hi] = a < b ? [a, b] : [b, a];
        const big = new Set(selectTrees(trees, hi));
        return selectTrees(trees, lo).every((t) => big.has(t));
      }),
    );
    expect(selectTrees(trees, 0)).toHaveLength(0);
    expect(selectTrees(trees, 1)).toHaveLength(trees.length);
  });
});

describe("treeSway", () => {
  it("is exactly 0 under Reduce_Motion and nonzero otherwise (property)", () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 100000 }), fc.integer({ min: 0, max: 5000 }), (tick, index) => {
        return treeSway(tick, index, true) === 0 && Math.abs(treeSway(tick, index, false)) <= 0.035 + 1e-12;
      }),
    );
    expect(treeSway(45, 0, false)).not.toBe(0);
  });
});

describe("tree geometry and mesh", () => {
  it("is 26 triangles with matching normals and colours", () => {
    const d = buildTreeGeometryData();
    expect(d.positions.length / 9).toBe(TREE_TRIANGLES);
    expect(d.normals.length).toBe(d.positions.length);
    expect(d.colors.length).toBe(d.positions.length);
  });

  const trees = placeTrees(LONG, [], [], 1);

  it("is one instanced mesh on the MAIN layer only (no AO, Bloom or occluder bits)", () => {
    const mesh = createTreeMesh(trees, "high")!;
    expect(mesh.count).toBe(trees.length);
    expect(mesh.layers.mask).toBe(MAIN);
    expect(mesh.layers.mask & (AO | BLOOM | OCCLUDER)).toBe(0);
  });

  it("draws no trees on the Low tier or with no trees", () => {
    expect(createTreeMesh(trees, "low")).toBeNull();
    expect(createTreeMesh([], "high")).toBeNull();
  });

  it("setTreeSway writes the shared uniform pair and zeroes motion under Reduce_Motion", () => {
    const mesh = createTreeMesh(trees, "medium")!;
    const u = (mesh.material as unknown as { userData: { swayUniforms: Record<string, { value: number }> } }).userData.swayUniforms;
    setTreeSway(mesh, 90, false);
    expect(u.uSwayTick!.value).toBe(90);
    expect(u.uSwayMotion!.value).toBe(1);
    setTreeSway(mesh, 91, true);
    expect(u.uSwayMotion!.value).toBe(0);
  });
});
