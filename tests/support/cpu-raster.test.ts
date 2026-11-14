// visual-pipeline-characters task 6.4: the CPU rasteriser.
// **Validates: Requirements 16.4, 18.1**
import { describe, expect, it } from "vitest";
import type { CameraPose } from "../../game/render3d/camera";
import {
  ID, createRaster, drawMesh, ndcCamera, orthographicCamera, perspectiveCamera, unproject, type Raster,
} from "./cpu-raster";

// Screen triangle (0,0) (8,0) (0,8) on an 8x8 raster, given in NDC.
const TRI = [-1, 1, 0, 1, 1, 0, -1, -1, 0];

function covered(r: Raster): number[] {
  const out: number[] = [];
  for (let p = 0; p < r.id.length; p++) if (r.id[p] !== ID.SKY) out.push(p);
  return out;
}

describe("cpu-raster", () => {
  it("fills a known triangle exactly (pixel centres on or inside the edges)", () => {
    const r = createRaster(8, 8);
    const written = drawMesh(r, ndcCamera(), null, TRI, null, [1, 0.5, 0.25], { id: ID.ENV });
    const expected: number[] = [];
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) if (x + y <= 7) expected.push(y * 8 + x);
    expect(expected).toHaveLength(36);
    expect(covered(r)).toEqual(expected);
    expect(written).toBe(36);
    expect(Array.from(r.colour.slice(0, 3))).toEqual([1, 0.5, 0.25]);
  });

  it("keeps the nearer triangle whatever the draw order", () => {
    const tri = (z: number): number[] => [-1, 1, z, 1, 1, z, -1, -1, z];
    for (const nearFirst of [true, false]) {
      const r = createRaster(8, 8);
      const near = (): number => drawMesh(r, ndcCamera(), null, tri(-0.5), null, [1, 0, 0], { id: ID.WOODY });
      const far = (): number => drawMesh(r, ndcCamera(), null, tri(0.5), null, [0, 1, 0], { id: ID.DRAC });
      if (nearFirst) { near(); far(); } else { far(); near(); }
      expect(r.id[0]).toBe(ID.WOODY);
      expect(Array.from(r.colour.slice(0, 3))).toEqual([1, 0, 0]);
      expect(r.depth[0]).toBeCloseTo(-0.5, 12);
    }
  });

  it("id buffer covers exactly the pixels the colour buffer was written to", () => {
    const r = createRaster(16, 16);
    drawMesh(r, ndcCamera(), null, [-0.9, -0.8, 0, 0.7, -0.2, 0, -0.1, 0.9, 0], null, [0.2, 0.3, 0.4], { id: ID.PICKUP });
    const byId = covered(r);
    const byColour: number[] = [];
    for (let p = 0; p < r.id.length; p++) if (r.colour[p * 3]! > 0 || r.colour[p * 3 + 1]! > 0) byColour.push(p);
    expect(byId.length).toBeGreaterThan(20);
    expect(byColour).toEqual(byId);
  });

  it("additive draws add to the colour, test depth and do not write it", () => {
    const r = createRaster(8, 8);
    drawMesh(r, ndcCamera(), null, TRI, null, [0.1, 0.1, 0.1], { id: ID.ENV });
    drawMesh(r, ndcCamera(), null, TRI, null, [0.2, 0.2, 0.2], { id: ID.POOL, additive: true, depthBias: 1e-3 });
    expect(r.colour[0]).toBeCloseTo(0.3, 6);
    expect(r.id[0]).toBe(ID.POOL);
    expect(r.depth[0]).toBe(0);
  });

  it("interpolates vertex colours in screen space for a flat-depth triangle", () => {
    const r = createRaster(8, 8);
    drawMesh(r, ndcCamera(), null, TRI, null, [1, 0, 0, 0, 1, 0, 0, 0, 1], { id: ID.ENV });
    const sum = (p: number): number => r.colour[p * 3]! + r.colour[p * 3 + 1]! + r.colour[p * 3 + 2]!;
    expect(sum(0)).toBeCloseTo(1, 6);
    expect(sum(3 * 8 + 2)).toBeCloseTo(1, 6);
  });
});

const POSE: CameraPose = {
  position: { x: 0, y: 100, z: 60 }, target: { x: 0, y: 0, z: 0 }, tiltDeg: 35, fovDeg: 40, yawDeg: 0,
};

describe("cpu-raster cameras", () => {
  it("a perspective camera puts the target at the screen centre and unproject returns the ground point", () => {
    const cam = perspectiveCamera(POSE, 200, 100);
    const r = createRaster(200, 100);
    // A large ground triangle around the target.
    drawMesh(r, cam, null, [-50, 0, -50, 50, 0, -50, 0, 0, 50], null, [1, 1, 1], { id: ID.ENV });
    const p = 50 * 200 + 100;
    expect(r.id[p]).toBe(ID.ENV);
    const w = unproject(cam, 100.5, 50.5, 200, 100, r.depth[p]!);
    expect(Math.abs(w[1])).toBeLessThan(0.05);
    expect(Math.hypot(w[0], w[2])).toBeLessThan(1);
  });

  it("an orthographic camera maps the target to the middle and keeps parallel lines parallel", () => {
    const cam = orthographicCamera(POSE, 10, 10);
    const m = cam.viewProj;
    const clip = (x: number, y: number, z: number): number[] => [0, 1, 2, 3].map((k) => m[k]! * x + m[4 + k]! * y + m[8 + k]! * z + m[12 + k]!);
    const a = clip(0, 0, 0);
    expect(Math.abs(a[0]!)).toBeLessThan(1e-9);
    expect(Math.abs(a[1]!)).toBeLessThan(1e-9);
    expect(a[3]).toBe(1);
    const s0 = clip(5, 0, 0), s1 = clip(5, 0, 8), t0 = clip(-5, 0, 0), t1 = clip(-5, 0, 8);
    expect(s1[0]! - s0[0]!).toBeCloseTo(t1[0]! - t0[0]!, 9);
  });
});
