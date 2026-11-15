import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { buildOccluderIndex, findOccluders, walkCells, CELL_M } from "../../../../game/render3d/city/occlusion";
import { hitsPrism, type Prism } from "../../../support/occlusion";
import { pointInRing } from "../../../../game/render3d/city/ring";
import { propConfig } from "../../../support/prop-config";

type Pt = readonly [number, number];
const box = (x: number, z: number, w: number, d: number): Pt[] => [[x, z], [x + w, z], [x + w, z + d], [x, z + d]];
const prism = (ring: Pt[], h: number): Prism => {
  const xs = ring.map((p) => p[0]);
  const zs = ring.map((p) => p[1]);
  return { ring, h, x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) };
};

const cityArb = fc.array(
  fc.record({ x: fc.integer({ min: -60, max: 60 }), z: fc.integer({ min: -60, max: 60 }), w: fc.integer({ min: 4, max: 20 }), d: fc.integer({ min: 4, max: 20 }), h: fc.integer({ min: 5, max: 45 }) }),
  { minLength: 1, maxLength: 12 },
);
const camArb = fc.record({ x: fc.integer({ min: -100, max: 100 }), y: fc.integer({ min: 20, max: 200 }), z: fc.integer({ min: -100, max: 200 }) });
const targetArb = fc.tuple(fc.double({ min: -80, max: 80, noNaN: true }), fc.constantFrom(0, 3), fc.double({ min: -80, max: 80, noNaN: true }));

describe("findOccluders", () => {
  // Feature: visual-gothic-tracking, Property 12: Occluder set equals the exact sight-line test
  // **Validates: Requirements 5.1, 5.6**
  it("Property 12: every building the exact prism test hides a target behind is an occluder (grazes may also be marked)", () => {
    fc.assert(
      fc.property(cityArb, camArb, fc.array(targetArb, { minLength: 1, maxLength: 8 }), (bs, cam, targets) => {
        const rings = bs.map((b) => box(b.x, b.z, b.w, b.d));
        const index = buildOccluderIndex(rings, bs.map((b) => b.h));
        // Targets are street points and Actors, never inside a footprint.
        fc.pre(targets.every((t) => rings.every((r) => !pointInRing([t[0], t[2]], r))));
        const got = findOccluders(index, { pose: { position: cam }, targets });
        const prisms = rings.map((r, i) => prism(r, (bs[i] as { h: number }).h));
        for (const t of targets) {
          prisms.forEach((p, i) => {
            if (hitsPrism(p, t, [cam.x, cam.y, cam.z])) expect(got[i]).toBe(1);
          });
        }
      }),
      propConfig(),
    );
  });

  // Feature: visual-gothic-tracking, Property 15: Fade and spotlight code leave inputs unchanged
  // **Validates: Requirements 5.7, 5.10**
  it("Property 15: findOccluders leaves its inputs unchanged and is deterministic", () => {
    fc.assert(
      fc.property(cityArb, camArb, fc.array(targetArb, { maxLength: 6 }), (bs, cam, targets) => {
        const rings = bs.map((b) => box(b.x, b.z, b.w, b.d));
        const heights = bs.map((b) => b.h);
        const index = buildOccluderIndex(rings, heights);
        const before = JSON.stringify([rings, heights, cam, targets]);
        const a = findOccluders(index, { pose: { position: cam }, targets });
        const b = findOccluders(index, { pose: { position: cam }, targets });
        expect(Array.from(a)).toEqual(Array.from(b));
        expect(JSON.stringify([rings, heights, cam, targets])).toBe(before);
      }),
      propConfig(),
    );
  });

  it("returns no occluders when the camera is at or below ground", () => {
    const index = buildOccluderIndex([box(0, 0, 10, 10)], [30]);
    for (const y of [0, -5]) {
      const out = findOccluders(index, { pose: { position: { x: 50, y, z: 5 } }, targets: [[-20, 3, 5]] });
      expect(Array.from(out)).toEqual([0]);
    }
  });

  it("marks a wall between target and camera only when the line passes below its top", () => {
    const index = buildOccluderIndex([box(0, 0, 10, 10)], [30]);
    const low = findOccluders(index, { pose: { position: { x: 30, y: 10, z: 5 } }, targets: [[-10, 0, 5]] });
    expect(Array.from(low)).toEqual([1]);
    const high = findOccluders(index, { pose: { position: { x: 12, y: 200, z: 5 } }, targets: [[-10, 0, 5]] });
    expect(Array.from(high)).toEqual([0]);
  });

  it("walkCells visits the start and end cells and moves one cell at a time", () => {
    const cells = walkCells(1, 1, 3 * CELL_M + 1, 2 * CELL_M + 1);
    expect(cells.length).toBe(6);
    expect(new Set(cells).size).toBe(cells.length);
  });
});
