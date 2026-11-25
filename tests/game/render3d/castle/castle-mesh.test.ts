// characters-feel-world task 2.3 (Requirement 18): castle mesh geometry, material and live-path wiring.
// **Validates: Requirements 18.1, 18.4, 18.5, 18.6, 18.7, 18.9**
import { MeshStandardMaterial, type Mesh } from "three";
import { describe, expect, it } from "vitest";
import {
  buildCastle, castleTriangles, CASTLE_BASE_COLOUR, CASTLE_MAX_TRIANGLES, createCastleMaterial,
} from "../../../../game/render3d/castle/castle-mesh";
import { MAIN } from "../../../../game/render3d/pipeline/layers";
import { buildScene, disposeScene } from "../../../../game/render3d/scene";
import { countScene } from "../../../../game/render3d/scene-stats";
import { buildSyntheticMaze } from "../../../support/synthetic-maze";
import { syntheticCity } from "../../../support/synthetic-city";

describe("buildCastle", () => {
  it("is one merged geometry within 4,000 triangles, with a 60-triangle bloom proxy", () => {
    const { geometry, bloomGeometry } = buildCastle(7);
    const tris = castleTriangles(geometry);
    console.log(`CASTLE triangles=${tris} bloomProxy=${castleTriangles(bloomGeometry)}`);
    expect(tris).toBeGreaterThan(1);
    expect(tris).toBeLessThanOrEqual(CASTLE_MAX_TRIANGLES);
    expect(castleTriangles(bloomGeometry)).toBe(60);
  });

  it("is deterministic in the seed", () => {
    const a = buildCastle(5).geometry.getAttribute("position").array;
    const b = buildCastle(5).geometry.getAttribute("position").array;
    expect(Array.from(a)).toEqual(Array.from(b));
  });

  it("falls back to a single triangle when the merge returns null or throws", () => {
    expect(castleTriangles(buildCastle(1, () => null).geometry)).toBe(1);
    expect(castleTriangles(buildCastle(1, () => { throw new Error("boom"); }).geometry)).toBe(1);
  });

  it("uses a fogged MeshStandardMaterial with the dark base colour", () => {
    const m = createCastleMaterial();
    expect(m).toBeInstanceOf(MeshStandardMaterial);
    expect(m.fog).toBe(true);
    expect(`#${m.color.getHexString()}`).toBe(CASTLE_BASE_COLOUR);
  });
});

describe("castle in buildScene (live path)", () => {
  const maze = buildSyntheticMaze({ cols: 4, rows: 4, spacing: 60, seed: 5 });
  const h = buildScene(maze, syntheticCity(maze));
  it("is in the scene graph at the sky position, off the slab, MAIN layer only", () => {
    const found: Mesh[] = [];
    h.scene.traverse((o) => { if (o.name === "castle") found.push(o as Mesh); });
    expect(found).toEqual([h.castle.mesh]);
    const p = h.castle.mesh.position;
    expect(p.y).toBeGreaterThanOrEqual(90);
    const b = h.slabBox;
    expect(p.x < b.minX || p.x > b.maxX || p.z < b.minZ || p.z > b.maxZ).toBe(true);
    expect({ x: p.x, y: p.y, z: p.z }).toEqual(h.castle.placement.position);
    expect(h.castle.mesh.layers.mask).toBe(MAIN);
    expect((h.castle.mesh.material as MeshStandardMaterial).fog).toBe(true);
    expect(countScene(h.castle.mesh).drawCalls).toBe(1);
    disposeScene(h);
  });
});
