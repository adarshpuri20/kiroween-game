// visual-city-shape task 9.1: slab outline.
// **Validates: Requirements 6.1, 6.5, 6.6, 6.8, 6.10**
import { describe, expect, it } from "vitest";
import {
  distanceToSegment,
  isCounterClockwise,
  isSelfIntersecting,
  pointInRing,
  ringArea,
  type Point,
} from "../../../../game/render3d/city/ring";
import { gaslampAvailable, gaslampMaze, gaslampName } from "../../../support/gaslamp";
import { SLAB_MARGIN_M, slabOutline, type Pt, type Seg } from "../../../../game/render3d/city/slab-outline";

function distToRing(p: Pt, ring: readonly Point[]): number {
  let d = Infinity;
  for (let i = 0; i < ring.length; i++) {
    d = Math.min(d, distanceToSegment(p, ring[i] as Point, ring[(i + 1) % ring.length] as Point));
  }
  return d;
}

const L: Seg[] = [
  { a: [0, 0], b: [200, 0] },
  { a: [200, 0], b: [200, 150] },
  { a: [0, 0], b: [0, 60] },
];

describe("slabOutline", () => {
  it("returns an empty ring for no input", () => {
    expect(slabOutline([], [])).toEqual([]);
  });

  it("is a simple CCW polygon that contains every input at least the margin from the edge", () => {
    const pts: Pt[] = [[100, 30], [-5, 30]];
    const ring = slabOutline(pts, L);
    expect(ring.length).toBeGreaterThanOrEqual(3);
    expect(isSelfIntersecting(ring)).toBe(false);
    expect(isCounterClockwise(ring)).toBe(true);
    const inputs: Pt[] = [...pts, ...L.flatMap((s) => [s.a, s.b])];
    for (const p of inputs) {
      expect(pointInRing(p, ring), `inside ${JSON.stringify(p)} ring ${JSON.stringify(ring)}`).toBe(true);
      expect(distToRing(p, ring)).toBeGreaterThan(SLAB_MARGIN_M - 2.5);
    }
  });

  it("is concave where the network is (not its bounding rectangle)", () => {
    const ring = slabOutline([], L);
    // The notch inside the L is outside the outline's own hull but the point (150, 120) is far from all streets.
    expect(pointInRing([150, 120], ring)).toBe(false);
  });

  it("includes a detached point far from the streets", () => {
    const p: Pt = [100, 100];
    const ring = slabOutline([p], L);
    expect(isSelfIntersecting(ring)).toBe(false);
    expect(pointInRing(p, ring)).toBe(true);
  });

  it("includes a point exactly twice the margin from the streets (tangent discs)", () => {
    const p: Pt = [100, 40];
    const ring = slabOutline([p], L);
    expect(pointInRing(p, ring)).toBe(true);
  });

  it.skipIf(!gaslampAvailable)(gaslampName("Gaslamp streets alone: simple, contains every street point, under 92% of its box"), () => {
    const maze = gaslampMaze!;
    const points: Pt[] = maze.junctions.map((j) => [j.x, j.y] as Pt);
    const segs: Seg[] = [];
    for (const c of maze.corridors) {
      for (let i = 0; i + 1 < c.polyline.length; i++) segs.push({ a: c.polyline[i]!, b: c.polyline[i + 1]! });
    }
    const ring = slabOutline(points, segs);
    expect(isSelfIntersecting(ring)).toBe(false);
    for (const s of segs) expect(pointInRing(s.a, ring)).toBe(true);
    for (const p of points) expect(pointInRing(p, ring)).toBe(true);
    const xs = ring.map((p) => p[0]);
    const zs = ring.map((p) => p[1]);
    const box = (Math.max(...xs) - Math.min(...xs)) * (Math.max(...zs) - Math.min(...zs));
    expect(ringArea(ring) / box).toBeLessThanOrEqual(0.92);
  });

  it("is deterministic", () => {
    expect(slabOutline([], L)).toEqual(slabOutline([], L));
  });

  it("bridges components separated by a gap wider than twice the margin", () => {
    const segs: Seg[] = [
      { a: [0, 0], b: [50, 0] },
      { a: [200, 0], b: [250, 0] },
    ];
    const ring = slabOutline([], segs);
    expect(isSelfIntersecting(ring)).toBe(false);
    for (const s of segs) {
      expect(pointInRing(s.a, ring)).toBe(true);
      expect(pointInRing(s.b, ring)).toBe(true);
    }
  });
});
