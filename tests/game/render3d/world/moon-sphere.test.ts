// characters-feel-world task 5.3 (W.2): the refined moon. Requirements 12.1, 12.2, 12.3.
import { afterAll, describe, expect, it } from "vitest";
import { Mesh, MeshStandardMaterial, type BufferGeometry } from "three";
import { buildScene, disposeScene } from "../../../../game/render3d/scene";
import { buildMoonSphere, moonTexture } from "../../../../game/render3d/world/moon-sphere";
import { BLOOM, MAIN } from "../../../../game/render3d/pipeline/layers";
import { MOON_POSITION } from "../../../../game/render3d/lighting";
import { buildSyntheticMaze } from "../../../support/synthetic-maze";
import { syntheticCity } from "../../../support/synthetic-city";

const tris = (g: BufferGeometry): number => (g.getIndex() ? g.getIndex()!.count : g.getAttribute("position").count) / 3;

describe("buildMoonSphere", () => {
  it("is a ~480-triangle lit sphere with a 64x64 map, a hidden 2-triangle billboard (no halo) and a BLOOM-only proxy", () => {
    // Task 17.3: the halo sphere is removed (it pinned the old blue ring); the billboard carries its own glow.
    const { sphere, billboard, bloomProxy } = buildMoonSphere(3);
    expect(tris(sphere.geometry)).toBe(480);
    const mat = sphere.material as MeshStandardMaterial;
    expect(mat.isMeshStandardMaterial).toBe(true);
    expect(mat.roughness).toBe(0.9);
    expect(mat.metalness).toBe(0);
    const img = mat.map!.image as { width: number; height: number };
    expect(img.width).toBe(64);
    expect(img.height).toBe(64);
    expect(billboard.name).toBe("moonBillboard");
    expect(billboard.visible).toBe(false);
    expect(tris(billboard.geometry)).toBe(2);
    expect(bloomProxy.layers.mask).toBe(BLOOM);
    expect(sphere.position.toArray()).toEqual([MOON_POSITION.x, MOON_POSITION.y, MOON_POSITION.z]);
  });

  it("makes the same texture for the same seed and a different one for another seed", () => {
    const a = moonTexture(5).image.data as Uint8Array;
    expect(Array.from(moonTexture(5).image.data as Uint8Array)).toEqual(Array.from(a));
    expect(Array.from(moonTexture(6).image.data as Uint8Array)).not.toEqual(Array.from(a));
  });
});

describe("moon in the live scene", () => {
  const maze = buildSyntheticMaze({ cols: 4, rows: 4, spacing: 60, seed: 5 });
  const handle = buildScene(maze, syntheticCity(maze));
  afterAll(() => disposeScene(handle));

  it("has a sphere moon (<= 600 triangles) and no bloom proxy in the scene", () => {
    const moon = handle.scene.getObjectByName("moon") as Mesh;
    expect(moon).toBeDefined();
    expect(moon.geometry.type).toBe("SphereGeometry");
    expect(tris(moon.geometry)).toBeLessThanOrEqual(600);
    expect(moon.layers.mask).toBe(MAIN);
    expect(handle.scene.getObjectByName("moonBloomProxy")).toBeUndefined();
    expect(handle.scene.getObjectByName("moonHalo")).toBeUndefined();
  });
});
