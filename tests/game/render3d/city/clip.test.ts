// visual-city-shape task 7.1: footprint clipping against street corridors.
// **Validates: Requirements 3.1, 3.2, 3.3, 3.5**
import { describe, expect, it } from "vitest";
import type { Maze } from "../../../../maze/types";
import { CORRIDOR_REACH_M, clipAll, clipToOutsideCorridors, corridorShapes } from "../../../../game/render3d/city/clip";
import type { CityInput } from "../../../../game/render3d/city/loader";
import { distanceToSegment, ringArea } from "../../../../game/render3d/city/ring";
import type { Ring } from "../../../../game/render3d/city/ring";

// One straight street along y = 0 from x = -100 to x = 100.
const street: Pick<Maze, "corridors" | "junctions"> = {
  junctions: [
    { id: 0, x: -100, y: 0 },
    { id: 1, x: 100, y: 0 },
  ],
  corridors: [
    {
      id: "a",
      from: 0,
      to: 1,
      length: 200,
      polyline: [
        [-100, 0],
        [100, 0],
      ],
    },
  ],
};

const box = (x0: number, y0: number, x1: number, y1: number): Ring => [
  [x0, y0],
  [x1, y0],
  [x1, y1],
  [x0, y1],
];

describe("clip", () => {
  it("builds one rectangle per segment and one disc per distinct vertex", () => {
    expect(corridorShapes(street)).toHaveLength(3);
  });

  it("leaves a footprint outside the corridor unchanged", () => {
    const city: CityInput = { buildings: [{ id: 1, ring: box(-10, 20, 10, 40), height: 10 }], green: [], plaza: [] };
    const r = clipAll(city, street);
    expect(r.buildings).toHaveLength(1);
    expect(ringArea(r.buildings[0]!.ring)).toBeCloseTo(400, 6);
    expect(r.dropped).toBe(0);
  });

  it("trims a footprint that overlaps the corridor so no vertex is inside it", () => {
    const city: CityInput = { buildings: [{ id: 2, ring: box(-20, 5, 20, 45), height: 12 }], green: [], plaza: [] };
    const r = clipAll(city, street);
    expect(r.buildings).toHaveLength(1);
    const ring = r.buildings[0]!.ring;
    for (const p of ring) {
      expect(distanceToSegment(p, [-100, 0], [100, 0])).toBeGreaterThanOrEqual(CORRIDOR_REACH_M - 1e-6);
    }
    expect(ringArea(ring)).toBeCloseTo(40 * (45 - CORRIDOR_REACH_M), 6);
    expect(r.buildings[0]!.id).toBe(2);
    expect(r.buildings[0]!.height).toBe(12);
  });

  it("drops a footprint that is mostly inside the corridor (under 40% left)", () => {
    const city: CityInput = { buildings: [{ id: 3, ring: box(-10, -10, 10, 16), height: 9 }], green: [], plaza: [] };
    const r = clipAll(city, street);
    expect(r.buildings).toHaveLength(0);
    expect(r.dropped).toBeGreaterThan(0);
  });

  it("gives split parts distinct sub-indices and keeps the id", () => {
    // A U-shape whose bottom bar lies in the street: the two arms survive as separate parts.
    const u: Ring = [
      [-30, -30],
      [30, -30],
      [30, 80],
      [20, 80],
      [20, 0],
      [-20, 0],
      [-20, 80],
      [-30, 80],
    ];
    const r = clipAll({ buildings: [{ id: 4, ring: u, height: 10 }], green: [], plaza: [] }, street);
    expect(r.buildings.every((b) => b.id === 4)).toBe(true);
    expect(r.buildings.map((b) => b.sub)).toEqual(r.buildings.map((_, i) => i));
  });

  it("clips parks and plazas the same way and is deterministic", () => {
    const city: CityInput = { buildings: [], green: [box(-20, 5, 20, 45)], plaza: [box(-20, -45, 20, -5)] };
    const a = clipAll(city, street);
    const b = clipAll(city, street);
    expect(a).toEqual(b);
    expect(a.green).toHaveLength(1);
    expect(a.plaza).toHaveLength(1);
    expect(ringArea(a.green[0]!)).toBeCloseTo(40 * (45 - CORRIDOR_REACH_M), 6);
  });

  it("returns the ring unchanged with no nearby shapes", () => {
    expect(clipToOutsideCorridors(box(0, 0, 5, 5), [])).toHaveLength(1);
  });
});
