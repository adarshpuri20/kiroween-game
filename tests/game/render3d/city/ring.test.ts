// visual-city-shape task 5.3: pure ring helpers.
// **Validates: Requirements 2.3, 3.3, 6.6**
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  distinctVertexCount,
  isCounterClockwise,
  isSelfIntersecting,
  orientCounterClockwise,
  pointInRing,
  ringArea,
  segmentsIntersect,
  signedArea,
  simplifyRing,
  type Point,
  type Ring,
} from "../../../../game/render3d/city/ring";

const square: Ring = [
  [0, 0],
  [10, 0],
  [10, 10],
  [0, 10],
];
const bowtie: Ring = [
  [0, 0],
  [10, 10],
  [10, 0],
  [0, 10],
];

describe("area and orientation", () => {
  it("is positive for ccw and negative for cw", () => {
    expect(signedArea(square)).toBe(100);
    expect(signedArea([...square].reverse())).toBe(-100);
    expect(ringArea([...square].reverse())).toBe(100);
    expect(isCounterClockwise(square)).toBe(true);
  });
  it("orients clockwise rings counter-clockwise and leaves ccw alone", () => {
    expect(orientCounterClockwise([...square].reverse())).toEqual([...square].reverse().reverse());
    expect(orientCounterClockwise(square)).toBe(square);
  });
  it("has zero area for fewer than 3 points", () => {
    expect(signedArea([[0, 0], [1, 1]])).toBe(0);
  });
});

describe("distinctVertexCount", () => {
  it("ignores repeated vertices", () => {
    expect(distinctVertexCount([[0, 0], [0, 0], [1, 0], [1, 0], [0, 1]])).toBe(3);
    expect(distinctVertexCount([])).toBe(0);
  });
});

describe("segmentsIntersect", () => {
  it("detects crossing, touching, collinear overlap and misses", () => {
    expect(segmentsIntersect([0, 0], [2, 2], [0, 2], [2, 0])).toBe(true);
    expect(segmentsIntersect([0, 0], [2, 0], [2, 0], [2, 2])).toBe(true);
    expect(segmentsIntersect([0, 0], [2, 0], [1, 0], [3, 0])).toBe(true);
    expect(segmentsIntersect([0, 0], [1, 0], [2, 0], [3, 0])).toBe(false);
    expect(segmentsIntersect([0, 0], [1, 0], [0, 1], [1, 1])).toBe(false);
  });
});

describe("pointInRing", () => {
  it("classifies inside, outside and boundary points", () => {
    expect(pointInRing([5, 5], square)).toBe(true);
    expect(pointInRing([11, 5], square)).toBe(false);
    expect(pointInRing([10, 5], square)).toBe(true);
    expect(pointInRing([0, 0], square)).toBe(true);
  });
  it("handles a concave ring", () => {
    const ell: Ring = [[0, 0], [10, 0], [10, 4], [4, 4], [4, 10], [0, 10]];
    expect(pointInRing([2, 8], ell)).toBe(true);
    expect(pointInRing([8, 8], ell)).toBe(false);
  });
});

describe("isSelfIntersecting", () => {
  it("accepts simple rings and rejects a bowtie", () => {
    expect(isSelfIntersecting(square)).toBe(false);
    expect(isSelfIntersecting(bowtie)).toBe(true);
  });
  it("rejects degenerate rings", () => {
    expect(isSelfIntersecting([[0, 0], [1, 1]])).toBe(true);
    expect(isSelfIntersecting([[0, 0], [1, 0], [1, 0], [0, 1]])).toBe(true);
  });
  it("rejects a spike at the wrap-around vertex", () => {
    expect(isSelfIntersecting([[5, 0], [5, 5], [0, 0], [10, 0]])).toBe(true);
  });
  it("rejects a spike that folds back over its neighbour", () => {
    expect(isSelfIntersecting([[0, 0], [10, 0], [5, 0], [5, 5]])).toBe(true);
  });
  it("rejects a vertex touching a non-adjacent edge", () => {
    expect(isSelfIntersecting([[0, 0], [10, 0], [10, 10], [5, 0], [0, 10]])).toBe(true);
  });
});

describe("simplifyRing", () => {
  it("removes near-collinear vertices and keeps corners", () => {
    const noisy: Ring = [[0, 0], [5, 0.1], [10, 0], [10, 5], [10, 10], [0, 10]];
    const out = simplifyRing(noisy, 0.5);
    expect(out).toEqual([[0, 0], [10, 0], [10, 10], [0, 10]]);
  });
  it("returns the input for tolerance 0 and for tiny rings", () => {
    expect(simplifyRing(square, 0)).toBe(square);
    const tri: Ring = [[0, 0], [1, 0], [0, 1]];
    expect(simplifyRing(tri, 5)).toBe(tri);
  });
  it("never drops below 3 vertices", () => {
    expect(simplifyRing(square, 1000).length).toBeGreaterThanOrEqual(3);
  });
});

describe("properties", () => {
  const pointArb = fc.tuple(fc.integer({ min: -50, max: 50 }), fc.integer({ min: -50, max: 50 }));

  it("simplification keeps a subsequence of the input within tolerance count bounds", () => {
    fc.assert(
      fc.property(fc.array(pointArb, { minLength: 4, maxLength: 30 }), fc.double({ min: 0.1, max: 10, noNaN: true }), (pts, tol) => {
        const ring = pts as Ring;
        const out = simplifyRing(ring, tol);
        expect(out.length).toBeLessThanOrEqual(ring.length);
        expect(out.length).toBeGreaterThanOrEqual(3);
        let k = 0;
        for (const p of out) {
          while (k < ring.length && (ring[k]?.[0] !== p[0] || ring[k]?.[1] !== p[1])) k++;
          expect(k).toBeLessThan(ring.length);
          k++;
        }
      }),
      { numRuns: 100 },
    );
  });

  it("orienting is idempotent and gives non-negative area; reversing flips the sign", () => {
    fc.assert(
      fc.property(fc.array(pointArb, { minLength: 3, maxLength: 12 }), (pts) => {
        const ring = pts as Ring;
        const oriented = orientCounterClockwise(ring);
        expect(signedArea(oriented)).toBeGreaterThanOrEqual(0);
        expect(orientCounterClockwise(oriented)).toBe(oriented);
        expect(signedArea([...ring].reverse() as Point[])).toBeCloseTo(-signedArea(ring), 9);
      }),
      { numRuns: 100 },
    );
  });

  it("an axis-aligned rectangle is simple and contains its centre", () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 40 }), fc.integer({ min: 1, max: 40 }), (w, h) => {
        const r: Ring = [[0, 0], [w, 0], [w, h], [0, h]];
        expect(isSelfIntersecting(r)).toBe(false);
        expect(pointInRing([w / 2, h / 2], r)).toBe(true);
        expect(ringArea(r)).toBe(w * h);
      }),
      { numRuns: 50 },
    );
  });
});
