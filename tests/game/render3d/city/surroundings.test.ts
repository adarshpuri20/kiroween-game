// characters-feel-world task 5.1 (W.1): surroundings geometry and their place in the live scene (merged into `roofs`).
// Property 8 (the triangle budget as a property) is task 5.2 and is not written here.
// **Validates: Requirements 11.1, 11.2, 11.3**
import { afterAll, describe, expect, it } from "vitest";
import type { Mesh } from "three";
import {
  buildSurroundings, ROAD_INNER_M, ROW0_OFFSET_M, SURROUND_BUDGET, SURROUND_MAX_HEIGHT_M, SURROUND_REACH_M,
} from "../../../../game/render3d/city/surroundings";
import { MAIN } from "../../../../game/render3d/pipeline/layers";
import { buildScene, disposeScene, setCityTier } from "../../../../game/render3d/scene";
import type { QualityTier } from "../../../../game/render3d/quality/tier-selector";
import { gaslampAvailable, gaslampMaze, gaslampName } from "../../../support/gaslamp";
import { gaslampCity } from "../../../support/gaslamp-city";
import { syntheticCity } from "../../../support/synthetic-city";
import { buildSyntheticMaze } from "../../../support/synthetic-maze";

const SLABS = [
  { minX: -319, maxX: 420, minZ: -700, maxZ: 180 },
  { minX: 0, maxX: 120, minZ: -90, maxZ: 0 },
];
const tris = (g: { index: { count: number } | null } | null): number => (g?.index ? g.index.count / 3 : 0);

describe("buildSurroundings", () => {
  it("is null at Low and within the triangle budget at Medium and High", () => {
    for (const s of SLABS) {
      expect(buildSurroundings(s, 7, "low")).toBeNull();
      for (const tier of ["medium", "high"] as const) {
        const t = tris(buildSurroundings(s, 7, tier));
        expect(t).toBeGreaterThan(0);
        expect(t).toBeLessThanOrEqual(SURROUND_BUDGET[tier]);
      }
    }
  });

  it("is deterministic and depends on the seed", () => {
    const a = buildSurroundings(SLABS[0]!, 7, "high")!.getAttribute("position").array;
    expect(Array.from(buildSurroundings(SLABS[0]!, 7, "high")!.getAttribute("position").array)).toEqual(Array.from(a));
    expect(Array.from(buildSurroundings(SLABS[0]!, 8, "high")!.getAttribute("position").array)).not.toEqual(Array.from(a));
  });

  it("stays outside the slab box, within the reach and under the height cap; no Math.random", () => {
    for (const s of SLABS) {
      const g = buildSurroundings(s, 3, "high")!;
      const p = g.getAttribute("position");
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
        const dx = Math.max(s.minX - x, 0, x - s.maxX), dz = Math.max(s.minZ - z, 0, z - s.maxZ);
        expect(Math.max(dx, dz)).toBeGreaterThanOrEqual(ROAD_INNER_M - 1e-9);
        expect(Math.max(dx, dz)).toBeLessThanOrEqual(SURROUND_REACH_M + 1e-9);
        expect(y).toBeLessThanOrEqual(SURROUND_MAX_HEIGHT_M + 1e-9);
      }
      expect(ROW0_OFFSET_M).toBeGreaterThan(ROAD_INNER_M);
    }
  });
});

describe("surroundings in the live scene (merged into roofs)", () => {
  const maze = buildSyntheticMaze({ cols: 4, rows: 4, spacing: 60, seed: 5 });
  const h = buildScene(maze, syntheticCity(maze));
  afterAll(() => disposeScene(h));
  const base = (): number => {
    const c = h.data.city!;
    return c.roofs.indices.length / 3 + c.roofDetail.indices.length / 3;
  };

  it("are present at High and Medium, absent at Low, and right after High -> Medium -> Low -> High", () => {
    const seen: Record<string, number> = {};
    for (const tier of ["high", "medium", "low", "high"] as QualityTier[]) {
      setCityTier(h, tier);
      const roofs = h.scene.getObjectByName("roofs") as Mesh;
      const extra = tris(roofs.geometry as never) - base();
      seen[tier] = extra;
      if (tier === "low") expect(extra).toBe(0);
      else {
        expect(extra).toBeGreaterThan(0);
        expect(extra).toBeLessThanOrEqual(SURROUND_BUDGET[tier]);
      }
      expect(roofs.layers.mask).toBe(MAIN);
      expect([roofs.castShadow, roofs.receiveShadow]).toEqual([false, true]);
      // The shadow twin never holds them: the shadow pass is unchanged.
      expect(tris((h.roofShadow as Mesh).geometry as never)).toBe(h.data.city!.roofs.indices.length / 3);
    }
    expect(seen.high).toBe(tris(buildSurroundings(h.slabBox, h.seed, "high") as never));
    expect(seen.medium).toBe(tris(buildSurroundings(h.slabBox, h.seed, "medium") as never));
  });

  it("use a fade index the table holds and never writes", () => {
    setCityTier(h, "high");
    const bid = (h.scene.getObjectByName("roofs") as Mesh).geometry.getAttribute("aBid");
    const n = h.data.city!.footprintRings.length;
    expect(bid.getX(bid.count - 1)).toBe(n);
    expect(h.fade!.table.bytes.length).toBeGreaterThan(n);
    expect(h.fade!.table.bytes[n]).toBe(0);
  });
});

describe("surroundings on Gaslamp", () => {
  it(gaslampName("Gaslamp: triangle counts per tier"), () => {
    if (!gaslampAvailable || !gaslampMaze) return;
    const h = buildScene(gaslampMaze, gaslampCity(gaslampMaze));
    const out: string[] = [];
    for (const tier of ["high", "medium", "low"] as const) {
      const t = tris(buildSurroundings(h.slabBox, h.seed, tier) as never);
      out.push(`${tier} ${t}`);
      expect(t).toBeLessThanOrEqual(SURROUND_BUDGET[tier]);
    }
    console.log(`SURROUNDINGS triangles ${out.join(", ")}`);
    disposeScene(h);
  });
});
