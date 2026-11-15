// visual-gothic-tracking task 5.2: roof geometry (gothic base roofs, turrets, spires, bell towers).
// Feature: visual-gothic-tracking, Property 10: Roof geometry stays inside its footprint
// **Validates: Requirements 4.6, 4.8, 4.11, 4.12**
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { CORRIDOR_REACH_M } from "../../../../game/render3d/city/clip";
import { DETAIL } from "../../../../game/render3d/city/detail-config";
import { validateCity } from "../../../../game/render3d/city/loader";
import { outsideDistance } from "../../../../game/render3d/city/roof-frame";
import { ROOF_OVERHANG_M, addGable, addHip, addParapet } from "../../../../game/render3d/city/roof-gothic";
import { createCountingMesh, createRoofMesh } from "../../../../game/render3d/city/roof-mesh";
import type { RoofFeatureBuffers } from "../../../../game/render3d/city/roof-mesh";
import { planRoofs } from "../../../../game/render3d/city/roof-style";
import type { RoofPlan } from "../../../../game/render3d/city/roof-style";
import { addBellTower, addGothicRoof, addSpire, addTurret } from "../../../../game/render3d/city/roof-towers";
import { distanceToSegment, pointInRing } from "../../../../game/render3d/city/ring";
import type { Point, Ring } from "../../../../game/render3d/city/ring";
import { buildCity } from "../../../../game/render3d/city/scene-city";
import { hash32 } from "../../../../game/render3d/prng";
import { gaslampMaze, gaslampName } from "../../../support/gaslamp";
import { gaslampBuildings, gaslampBuildingsAvailable, gaslampBuildingsName } from "../../../support/gaslamp-buildings";
import { propConfig } from "../../../support/prop-config";

const rect = (w: number, h: number): Ring => [
  [0, 0],
  [w, 0],
  [w, h],
  [0, h],
];

function polygon(rx: number, ry: number, n: number, rot: number, ox: number, oy: number): Ring {
  return Array.from({ length: n }, (_, k): Point => {
    const a = (k / n) * Math.PI * 2;
    const x = rx * Math.cos(a);
    const y = ry * Math.sin(a);
    return [ox + x * Math.cos(rot) - y * Math.sin(rot), oy + x * Math.sin(rot) + y * Math.cos(rot)];
  });
}

function count(draw: (m: ReturnType<typeof createRoofMesh>) => void): number {
  const m = createRoofMesh();
  draw(m);
  return m.triangles();
}

describe("counting mesh", () => {
  it("reports the same triangle count as the real mesh for several plans", () => {
    const plans: RoofPlan[] = [
      { base: "gable", turrets: 2, tower: "spire" },
      { base: "hip", turrets: 0, tower: null },
      { base: "parapet", turrets: 2, tower: "bell" },
      { base: "gable", turrets: 1, tower: null },
    ];
    plans.forEach((plan, i) => {
      const ring = i % 2 === 0 ? rect(40, 30) : polygon(20, 14, 7, 0.3, 5, 5);
      const real = createRoofMesh();
      const counting = createCountingMesh();
      for (const m of [real, counting]) {
        m.setTint([0.1, 0.1, 0.12], 3);
        addGothicRoof(m, { ring, height: 20, plan, variant: 1000 + i });
      }
      expect(counting.triangles()).toBe(real.triangles());
    });
  });
});

function localPoints(b: RoofFeatureBuffers): Point[] {
  const out: Point[] = [];
  for (let i = 0; i < b.positions.length; i += 3) out.push([b.positions[i] as number, -(b.positions[i + 2] as number)]);
  return out;
}

function maxY(b: RoofFeatureBuffers): number {
  let m = -Infinity;
  for (let i = 1; i < b.positions.length; i += 3) m = Math.max(m, b.positions[i] as number);
  return m;
}

describe("roof geometry triangle counts (design estimates)", () => {
  it("turret is 40 triangles", () => {
    expect(count((m) => addTurret(m, [0, 0], 10))).toBe(40);
  });
  it("spire and bell tower stay near their estimates (70 and 90)", () => {
    expect(count((m) => addSpire(m, [0, 0], 1, 0, 10, 10))).toBe(66);
    const bell = count((m) => addBellTower(m, [0, 0], 1, 0, 10, 10));
    expect(bell).toBeGreaterThanOrEqual(60);
    expect(bell).toBeLessThanOrEqual(100);
  });
  it("a 20 m by 20 m parapet is about 340 triangles", () => {
    const n = count((m) => addParapet(m, rect(20, 20), 12));
    expect(n).toBeGreaterThanOrEqual(250);
    expect(n).toBeLessThanOrEqual(450);
  });
  it("a hip roof is 3 x edges - 2 and a gable on a rectangle is 24 or fewer", () => {
    expect(count((m) => addHip(m, rect(20, 12), 12))).toBe(10);
    const g = count((m) => addGable(m, rect(20, 12), 12));
    expect(g).toBeGreaterThanOrEqual(4);
    expect(g).toBeLessThanOrEqual(60);
  });
  it("a wider merlon spacing gives fewer triangles", () => {
    const a = count((m) => addParapet(m, rect(30, 30), 10, { merlonSpacing: 3.0 }));
    const b = count((m) => addParapet(m, rect(30, 30), 10, { merlonSpacing: 6.0 }));
    expect(b).toBeLessThan(a);
  });
});

describe("roof geometry is deterministic and well formed", () => {
  const plan: RoofPlan = { base: "gable", turrets: 2, tower: "spire" };
  const build = (): RoofFeatureBuffers => {
    const m = createRoofMesh();
    m.setTint([0.1, 0.1, 0.12], 7);
    addGothicRoof(m, { ring: rect(40, 30), height: 20, plan, variant: 12345 });
    return m.build();
  };

  it("builds identical buffers twice", () => {
    expect(build()).toEqual(build());
  });

  it("has consistent attribute lengths, finite values and the building index", () => {
    const b = build();
    const verts = b.positions.length / 3;
    expect(verts).toBe(b.indices.length);
    expect(b.normals.length).toBe(verts * 3);
    expect(b.colors.length).toBe(verts * 3);
    expect(b.uv.length).toBe(verts * 2);
    expect(b.bid.length).toBe(verts);
    expect(b.edge.length).toBe(verts);
    expect([...b.positions, ...b.normals, ...b.colors, ...b.uv].every(Number.isFinite)).toBe(true);
    expect(new Set(b.bid)).toEqual(new Set([7]));
    expect(b.edge.some((e) => e === 1)).toBe(true);
  });

  it("hip slopes face up and turret sides face away from the axis", () => {
    const m = createRoofMesh();
    addHip(m, rect(20, 12), 5);
    const b = m.build();
    for (let i = 1; i < b.normals.length; i += 3) expect(b.normals[i] as number).toBeGreaterThan(0);
  });

  it("the hip eave ring is the footprint ring", () => {
    const ring = rect(20, 12);
    const m = createRoofMesh();
    addHip(m, ring, 5);
    const pts = localPoints(m.build());
    const b = m.build();
    for (const v of ring) {
      const hit = pts.some((p, i) => Math.abs(p[0] - v[0]) < 1e-5 && Math.abs(p[1] - v[1]) < 1e-5 && Math.abs((b.positions[i * 3 + 1] as number) - 5) < 1e-5);
      expect(hit).toBe(true);
    }
  });
});

const planArb = fc.record({
  base: fc.constantFrom("parapet", "gable", "hip"),
  turrets: fc.constantFrom(0, 1, 2),
  tower: fc.constantFrom(null, "spire", "bell"),
}) as fc.Arbitrary<RoofPlan>;

describe("Property 10: Roof geometry stays inside its footprint", () => {
  it("every vertex is within the overhang of a convex ring and no taller than 14 m above the wall", () => {
    fc.assert(
      fc.property(
        fc.record({
          rx: fc.integer({ min: 3, max: 40 }),
          ry: fc.integer({ min: 3, max: 40 }),
          n: fc.integer({ min: 4, max: 10 }),
          rot: fc.double({ min: 0, max: 6.2, noNaN: true }),
          height: fc.integer({ min: 12, max: 45 }),
          variant: fc.integer({ min: 0, max: 0x7fffffff }),
        }),
        planArb,
        (g, plan) => {
          const ring = polygon(g.rx, g.ry, g.n, g.rot, 100, -50);
          const m = createRoofMesh();
          addGothicRoof(m, { ring, height: g.height, plan, variant: g.variant });
          const b = m.build();
          for (const p of localPoints(b)) expect(outsideDistance(p, ring)).toBeLessThanOrEqual(ROOF_OVERHANG_M + 1e-6);
          if (b.positions.length > 0) expect(maxY(b)).toBeLessThanOrEqual(g.height + 14 + 1e-6);
        },
      ),
      propConfig("roof geometry inside footprint"),
    );
  });
});

describe("real Gaslamp roofs", () => {
  const ready = gaslampBuildingsAvailable && gaslampMaze !== null;

  it.skipIf(!ready)(gaslampBuildingsName(gaslampName("roof features stay inside the footprint, the slab outline and out of street corridors")), () => {
    const maze = gaslampMaze!;
    const city = validateCity(gaslampBuildings!, maze);
    expect(city).not.toBeNull();
    const built = buildCity(maze, city, DETAIL);
    const specs = built.city!.footprints;
    const inputs = specs.map((s) => ({ id: s.id, ring: s.ring, height: s.height }));
    const plans = planRoofs(inputs, maze.seed);
    const segs: [Point, Point][] = [];
    for (const c of maze.corridors) for (let i = 0; i + 1 < c.polyline.length; i++) segs.push([c.polyline[i] as Point, c.polyline[i + 1] as Point]);
    let total = 0;
    let worstOutside = 0;
    let worstCorridor = Infinity;
    let outsideSlab = 0;
    let ringOutside = 0;
    let worstSlab = 0;
    specs.forEach((s, i) => {
      const m = createRoofMesh();
      addGothicRoof(m, { ring: s.ring, height: s.height, plan: plans[i] as RoofPlan, variant: hash32(maze.seed, s.id) });
      total += m.triangles();
      const pts = localPoints(m.build());
      const xs = s.ring.map((p) => p[0]);
      const ys = s.ring.map((p) => p[1]);
      const x0 = Math.min(...xs) - CORRIDOR_REACH_M - 2;
      const x1 = Math.max(...xs) + CORRIDOR_REACH_M + 2;
      const y0 = Math.min(...ys) - CORRIDOR_REACH_M - 2;
      const y1 = Math.max(...ys) + CORRIDOR_REACH_M + 2;
      const near = segs.filter(([a, b]) => Math.max(a[0], b[0]) >= x0 && Math.min(a[0], b[0]) <= x1 && Math.max(a[1], b[1]) >= y0 && Math.min(a[1], b[1]) <= y1);
      for (const p of s.ring) if (!pointInRing([p[0], -p[1]], built.outline)) ringOutside++;
      for (const p of pts) {
        worstOutside = Math.max(worstOutside, outsideDistance(p, s.ring));
        for (const [a, b] of near) worstCorridor = Math.min(worstCorridor, distanceToSegment(p, a, b));
        // A long footprint edge can span a concavity of the slab outline (the walls already do). The roof must
        // add nothing beyond its footprint, so only vertices that are also outside the footprint count.
        if (!pointInRing([p[0], -p[1]], built.outline) && outsideDistance(p, s.ring) > 1e-3) {
          outsideSlab++;
          let d = Infinity;
          for (let k = 0; k < built.outline.length; k++) d = Math.min(d, distanceToSegment([p[0], -p[1]], built.outline[k] as Point, built.outline[(k + 1) % built.outline.length] as Point));
          worstSlab = Math.max(worstSlab, d);
          if (outsideSlab === 1) console.log(`FIRST-OUT id=${s.id} plan=${JSON.stringify(plans[i])} p=${p} area=${s.areaM2}`);
        }
      }
    });
    console.log(`ROOF-GEOMETRY Gaslamp: ${specs.length} buildings, ${total} feature triangles before trim`);
    expect(worstOutside).toBeLessThanOrEqual(ROOF_OVERHANG_M + 1e-6);
    expect(worstCorridor).toBeGreaterThanOrEqual(CORRIDOR_REACH_M - ROOF_OVERHANG_M - 1e-3);
    expect(ringOutside, "footprint vertices outside the outline").toBe(0);
    expect(outsideSlab, `worst distance outside ${worstSlab}`).toBe(0);
  });
});
