// Feature: visual-pipeline-characters, task 2.5: subdivideForBake and bevelFootprint.
// **Validates: Requirements 20.4, 20.5, 21.1, 13.10**
import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { BAKE } from "../../../../game/render3d/baked/bake-lighting";
import { bevelFootprint, subdivideForBake, zoneBoxes, type BakeZones } from "../../../../game/render3d/baked/env-geometry";

const quad = (w: number): { p: number[]; i: number[] } => ({
  p: [0, 0, 0, w, 0, 0, w, 0, w, 0, 0, w],
  i: [0, 2, 1, 0, 3, 2],
});
const lampAt = (x: number, z: number): BakeZones => ({ lamps: [{ x, z }], rects: [] });

function maxEdgeInCircle(m: { positions: Float32Array; indices: Uint32Array }, cx: number, cz: number, r: number): number {
  let worst = 0;
  for (let t = 0; t < m.indices.length; t += 3) {
    const v = [0, 1, 2].map((k) => m.indices[t + k]! * 3);
    const inside = v.some((o) => {
      return Math.hypot(m.positions[o]! - cx, m.positions[o + 2]! - cz) <= r;
    });
    if (!inside) continue;
    for (let k = 0; k < 3; k++) {
      const a = v[k]!;
      const b = v[(k + 1) % 3]!;
      worst = Math.max(worst, Math.hypot(m.positions[a]! - m.positions[b]!, m.positions[a + 2]! - m.positions[b + 2]!));
    }
  }
  return worst;
}

describe("subdivideForBake", () => {
  it("keeps far triangles coarse", () => {
    const q = quad(1000);
    const out = subdivideForBake(q.p, q.i, BAKE.CELL_M, lampAt(500, 500));
    let far = 0;
    for (let t = 0; t < out.indices.length; t += 3) {
      const o = out.indices[t]! * 3;
      if (out.positions[o]! < 100 && out.positions[o + 2]! < 100) far++;
    }
    expect(far).toBeLessThanOrEqual(4);
  });

  it("leaves no edge above CELL_M inside a lamp zone and conserves area", () => {
    const q = quad(200);
    const out = subdivideForBake(q.p, q.i, BAKE.CELL_M, lampAt(100, 100));
    expect(out.indices.length).toBeGreaterThan(6);
    expect(maxEdgeInCircle(out, 100, 100, BAKE.POOL_RADIUS_M)).toBeLessThanOrEqual(BAKE.CELL_M + 1e-6);
    expect(zoneBoxes(lampAt(100, 100)).length).toBe(1);
    let area = 0;
    for (let t = 0; t < out.indices.length; t += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => out.indices[t + k]! * 3) as [number, number, number];
      const P = out.positions;
      area += Math.abs((P[b]! - P[a]!) * (P[c + 2]! - P[a + 2]!) - (P[c]! - P[a]!) * (P[b + 2]! - P[a + 2]!)) / 2;
    }
    expect(area).toBeCloseTo(200 * 200, 0);
  });

  it("does nothing without zones and is deterministic", () => {
    const q = quad(100);
    const none = subdivideForBake(q.p, q.i, 4, { lamps: [], rects: [] });
    expect(none.indices.length).toBe(6);
    const a = subdivideForBake(q.p, q.i, 4, lampAt(50, 50));
    const b = subdivideForBake(q.p, q.i, 4, lampAt(50, 50));
    expect(Array.from(a.positions)).toEqual(Array.from(b.positions));
    expect(Array.from(a.indices)).toEqual(Array.from(b.indices));
  });

  it("splits near a footprint rectangle", () => {
    const q = quad(100);
    const out = subdivideForBake(q.p, q.i, 4, { lamps: [], rects: [{ x0: 40, z0: 40, x1: 60, z1: 60 }] });
    expect(out.indices.length).toBeGreaterThan(6);
  });
});

function faceCheck(m: { positions: Float32Array; normals: Float32Array; indices: Uint32Array }): void {
  const P = m.positions;
  const Nn = m.normals;
  for (let v = 0; v < Nn.length; v += 3) expect(Math.hypot(Nn[v]!, Nn[v + 1]!, Nn[v + 2]!)).toBeCloseTo(1, 5);
  for (let t = 0; t < m.indices.length; t += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => m.indices[t + k]!) as [number, number, number];
    const u = [P[b * 3]! - P[a * 3]!, P[b * 3 + 1]! - P[a * 3 + 1]!, P[b * 3 + 2]! - P[a * 3 + 2]!];
    const w = [P[c * 3]! - P[a * 3]!, P[c * 3 + 1]! - P[a * 3 + 1]!, P[c * 3 + 2]! - P[a * 3 + 2]!];
    const f = [u[1]! * w[2]! - u[2]! * w[1]!, u[2]! * w[0]! - u[0]! * w[2]!, u[0]! * w[1]! - u[1]! * w[0]!];
    const len = Math.hypot(f[0]!, f[1]!, f[2]!);
    expect(len / 2).toBeGreaterThan(1e-9);
    for (const vi of [a, b, c]) {
      const d = (f[0]! * Nn[vi * 3]! + f[1]! * Nn[vi * 3 + 1]! + f[2]! * Nn[vi * 3 + 2]!) / len;
      expect(d).toBeGreaterThanOrEqual(Math.cos(Math.PI / 4) - 1e-6);
    }
  }
}

describe("bevelFootprint", () => {
  const square: [number, number][] = [[0, 0], [20, 0], [20, 20], [0, 20]];
  const ell: [number, number][] = [[0, 0], [30, 0], [30, 10], [10, 10], [10, 30], [0, 30]];

  it("bevels a square: smooth unit normals, no degenerate triangles", () => {
    const m = bevelFootprint(square, 0.8, 8);
    expect(m.indices.length).toBeGreaterThan(0);
    faceCheck(m);
    let maxY = 0;
    for (let i = 1; i < m.positions.length; i += 3) maxY = Math.max(maxY, m.positions[i]!);
    expect(maxY).toBe(8);
  });

  it("bevels an L shape and accepts either winding", () => {
    faceCheck(bevelFootprint(ell, 0.8, 8));
    faceCheck(bevelFootprint(ell.slice().reverse(), 0.8, 8));
  });

  it("adds an edge loop at WALL_AO_HEIGHT_M on walls taller than that", () => {
    const m = bevelFootprint(square, 0.8, 15);
    const ys = new Set<number>();
    for (let i = 1; i < m.positions.length; i += 3) ys.add(m.positions[i]!);
    expect(ys.has(BAKE.WALL_AO_HEIGHT_M)).toBe(true);
  });

  it("returns an empty mesh for a degenerate polygon", () => {
    expect(bevelFootprint([[0, 0], [1, 1]], 0.8).indices.length).toBe(0);
    expect(bevelFootprint([[0, 0], [1, 1], [2, 2]], 0.8).indices.length).toBe(0);
  });

  it("Property 24: bevelled rectangles and L shapes stay smooth and valid", () => {
    // Feature: visual-pipeline-characters, Property 24: Bevelled footprints stay smooth and valid
    // **Validates: Requirements 20.4, 20.5**
    const size = fc.integer({ min: 4, max: 60 });
    fc.assert(
      fc.property(size, size, size, size, fc.double({ min: 0.2, max: 1.2, noNaN: true }), fc.integer({ min: 4, max: 20 }), (w, d, nx, nz, bev, h) => {
        const rect: [number, number][] = [[0, 0], [w, 0], [w, d], [0, d]];
        faceCheck(bevelFootprint(rect, bev, h));
        const lw = w + nx;
        const ld = d + nz;
        const l: [number, number][] = [[0, 0], [lw, 0], [lw, d], [w, d], [w, ld], [0, ld]];
        faceCheck(bevelFootprint(l, bev, h));
      }),
      { numRuns: 100 },
    );
  });
});
