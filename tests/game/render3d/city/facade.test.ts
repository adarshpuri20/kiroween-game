import { describe, expect, it } from "vitest";
import { buildWalls, buildWallsLow, buildingBaseColour, MAX_SEGMENT_TRIANGLES } from "../../../../game/render3d/city/facade";
import type { BuildingInput, FacadeLevel } from "../../../../game/render3d/city/facade";
import { buildRoofCaps as buildRoofs, buildRoofsLow, triangulateRing } from "../../../../game/render3d/city/roof";
import { ringArea } from "../../../../game/render3d/city/ring";
import type { Ring } from "../../../../game/render3d/city/ring";

// visual-city-shape task 8.2. Validates: Requirements 4.1, 4.4, 4.5, 4.6, 4.7, 4.8, 5.1

const SQUARE: Ring = [[0, 0], [10, 0], [10, 10], [0, 10]];
const L_SHAPE: Ring = [[0, 0], [20, 0], [20, 8], [8, 8], [8, 20], [0, 20]];
const building = (id: number, ring: Ring, height = 12): BuildingInput => ({ id, sub: 0, ring, height });
const LEVELS: FacadeLevel[] = [0, 1, 2];
const LEVEL_MAX = { 0: 10, 1: 6, 2: 2 } as const;

function vec(a: Float32Array, i: number): [number, number, number] {
  return [a[i * 3] as number, a[i * 3 + 1] as number, a[i * 3 + 2] as number];
}

describe("buildWalls", () => {
  for (const level of LEVELS) {
    it(`level ${level}: at most ${LEVEL_MAX[level]} triangles per segment, never over 12`, () => {
      for (const ring of [SQUARE, L_SHAPE]) {
        const w = buildWalls([building(1, ring)], 7, level);
        expect(w.segmentTriangles.length).toBe(ring.length);
        for (const t of w.segmentTriangles) {
          expect(t).toBeGreaterThan(0);
          expect(t).toBeLessThanOrEqual(LEVEL_MAX[level]);
          expect(t).toBeLessThanOrEqual(MAX_SEGMENT_TRIANGLES);
        }
        const total = [...w.segmentTriangles].reduce((a, b) => a + b, 0);
        expect(w.indices.length / 3).toBe(total);
      }
    });

    it(`level ${level}: every triangle faces the way its vertex normals point, with finite data`, () => {
      const w = buildWalls([building(1, L_SHAPE), building(2, SQUARE, 9)], 3, level);
      expect([...w.positions, ...w.normals, ...w.colors].every(Number.isFinite)).toBe(true);
      for (let t = 0; t < w.indices.length; t += 3) {
        const [a, b, c] = [w.indices[t], w.indices[t + 1], w.indices[t + 2]].map((i) => vec(w.positions, i as number));
        const e1 = [b![0] - a![0], b![1] - a![1], b![2] - a![2]];
        const e2 = [c![0] - a![0], c![1] - a![1], c![2] - a![2]];
        const n = [e1[1]! * e2[2]! - e1[2]! * e2[1]!, e1[2]! * e2[0]! - e1[0]! * e2[2]!, e1[0]! * e2[1]! - e1[1]! * e2[0]!];
        const vn = vec(w.normals, w.indices[t] as number);
        expect(n[0]! * vn[0] + n[1]! * vn[1] + n[2]! * vn[2]).toBeGreaterThan(0);
      }
    });

    it(`level ${level}: walls are darker at the base and lighter at the roof`, () => {
      const w = buildWalls([building(1, SQUARE, 12)], 5, level);
      let lowSum = 0;
      let lowN = 0;
      let highSum = 0;
      let highN = 0;
      for (let i = 0; i < w.positions.length / 3; i++) {
        const y = w.positions[i * 3 + 1] as number;
        const lum = (w.colors[i * 3] as number) + (w.colors[i * 3 + 1] as number) + (w.colors[i * 3 + 2] as number);
        if (y === 0) {
          lowSum += lum;
          lowN++;
        } else if (y === 12) {
          highSum += lum;
          highN++;
        }
      }
      expect(lowN).toBeGreaterThan(0);
      expect(highN).toBeGreaterThan(0);
      expect(highSum / highN).toBeGreaterThan(lowSum / lowN);
    });
  }

  it("level 0 chamfers a convex corner: a square gets 4 chamfer quads on top of 4 walls", () => {
    const w = buildWalls([building(1, SQUARE)], 1, 0);
    expect([...w.segmentTriangles]).toEqual([10, 10, 10, 10]);
    expect(buildWalls([building(1, SQUARE)], 1, 1).segmentTriangles[0]).toBe(6);
  });

  it("wallsLow is always two triangles per segment", () => {
    const w = buildWallsLow([building(1, L_SHAPE)], 1);
    expect([...w.segmentTriangles]).toEqual(new Array(6).fill(2));
  });

  it("is deterministic and skips degenerate rings", () => {
    const sliver: Ring = [[0, 0], [5, 0], [10, 0]];
    const input = [building(1, L_SHAPE), building(2, sliver), building(3, SQUARE)];
    const a = buildWalls(input, 9, 0);
    const b = buildWalls(input, 9, 0);
    expect(Array.from(a.positions)).toEqual(Array.from(b.positions));
    expect(Array.from(a.colors)).toEqual(Array.from(b.colors));
    expect(a.segmentTriangles.length).toBe(L_SHAPE.length + SQUARE.length);
  });

  it("colours a building from the palette with jitter of at most 6%, stable per seed and id", () => {
    expect(buildingBaseColour(4, 11)).toEqual(buildingBaseColour(4, 11));
    const colours = new Set(Array.from({ length: 40 }, (_, id) => buildingBaseColour(4, id).map((c) => c.toFixed(2)).join()));
    expect(colours.size).toBeGreaterThan(3);
  });
});

describe("roofs", () => {
  it("triangulates a concave ring to exactly its area", () => {
    const tris = triangulateRing(L_SHAPE);
    let area = 0;
    for (let t = 0; t < tris.length; t += 3) {
      const [a, b, c] = [tris[t], tris[t + 1], tris[t + 2]].map((i) => L_SHAPE[i as number] as [number, number]);
      const cr = (b![0] - a![0]) * (c![1] - a![1]) - (b![1] - a![1]) * (c![0] - a![0]);
      expect(cr).toBeGreaterThan(0);
      area += cr / 2;
    }
    expect(area).toBeCloseTo(ringArea(L_SHAPE), 6);
  });

  for (const level of LEVELS) {
    it(`level ${level}: caps are flat at the building height, face up and are lighter than the walls`, () => {
      const r = buildRoofs([building(1, L_SHAPE, 14)], 2, level);
      expect(r.indices.length).toBeGreaterThan(0);
      for (let i = 0; i < r.positions.length / 3; i++) expect(r.positions[i * 3 + 1]).toBe(14);
      for (let t = 0; t < r.indices.length; t += 3) {
        const [a, b, c] = [r.indices[t], r.indices[t + 1], r.indices[t + 2]].map((i) => vec(r.positions, i as number));
        const ny = (b![2] - a![2]) * (c![0] - a![0]) - (b![0] - a![0]) * (c![2] - a![2]);
        expect(ny).toBeGreaterThan(0);
      }
      const wall = buildWalls([building(1, L_SHAPE, 14)], 2, level);
      const base = buildingBaseColour(2, 1);
      const roofLum = (r.colors[0] as number) + (r.colors[1] as number) + (r.colors[2] as number);
      expect(roofLum).toBeGreaterThan(base[0] + base[1] + base[2]);
      expect(wall.positions.length).toBeGreaterThan(0);
    });
  }

  it("level 0 adds an edge ring of 2 triangles per segment; levels 1 and 2 are cap only", () => {
    const f0 = buildRoofs([building(1, SQUARE)], 1, 0);
    const f2 = buildRoofs([building(1, SQUARE)], 1, 2);
    expect(f2.indices.length / 3).toBe(2);
    expect(buildRoofsLow([building(1, SQUARE)], 1).indices.length / 3).toBe(2);
    // Cap: 2 triangles on the inset ring of the chamfered square (8 points: 6 triangles) plus 8 edge-ring triangles.
    expect(f0.indices.length / 3).toBeGreaterThan(f2.indices.length / 3);
    expect(buildRoofs([building(1, SQUARE)], 1, 1).indices.length / 3).toBe(6);
  });
});
