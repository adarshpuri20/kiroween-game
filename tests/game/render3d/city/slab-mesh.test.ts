// visual-city-shape task 9.2: deck mesh, mist ring and the removal of the ground plate.
import { describe, expect, it } from "vitest";
import { Scene } from "three";
import { buildMist, MIST_ALPHA_INNER, MIST_WIDTH_M, MIST_Y } from "../../../../game/render3d/city/mist";
import { buildDeck, DECK_BEVEL_Y, DECK_BOTTOM_Y, DECK_TOP_Y } from "../../../../game/render3d/city/slab-mesh";
import { slabOutline } from "../../../../game/render3d/city/slab-outline";
import { createMaterials } from "../../../../game/render3d/materials";
import { buildSceneData } from "../../../../game/render3d/scene-data";
import { buildWorld } from "../../../../game/render3d/scene-world";
import { buildSyntheticMaze } from "../../../support/synthetic-maze";

const outline = slabOutline([], [{ a: [0, 0], b: [100, 0] }, { a: [100, 0], b: [100, 60] }]);

describe("deck mesh", () => {
  const d = buildDeck(outline);

  it("has the three heights and only upward-or-sideways normals", () => {
    const ys = new Set<number>();
    for (let i = 1; i < d.positions.length; i += 3) ys.add(Math.round((d.positions[i] as number) * 100) / 100);
    expect([...ys].sort((a, b) => a - b)).toEqual([DECK_BOTTOM_Y, DECK_BEVEL_Y, DECK_TOP_Y].map((y) => Math.round(y * 100) / 100));
    for (let i = 1; i < d.normals.length; i += 3) expect(d.normals[i] as number).toBeGreaterThanOrEqual(0);
  });

  it("top triangles face up and the deck is deterministic", () => {
    for (let t = 0; t < d.indices.length; t += 3) {
      const [a, b, c] = [d.indices[t], d.indices[t + 1], d.indices[t + 2]] as [number, number, number];
      if (a >= d.topVertexCount) continue;
      const p = (i: number, k: number) => d.positions[i * 3 + k] as number;
      const ny = (p(b, 2) - p(a, 2)) * (p(c, 0) - p(a, 0)) - (p(b, 0) - p(a, 0)) * (p(c, 2) - p(a, 2));
      expect(ny).toBeGreaterThan(0);
    }
    expect(buildDeck(outline)).toEqual(d);
  });

  it("returns empty buffers for a degenerate outline", () => {
    expect(buildDeck([]).indices.length).toBe(0);
  });
});

describe("mist ring", () => {
  it("fades from the outline outward at the mist height", () => {
    const m = buildMist(outline, "#000000");
    for (let i = 0; i < m.positions.length / 3; i++) expect(m.positions[i * 3 + 1]).toBe(MIST_Y);
    expect(m.colors[3]).toBeCloseTo(MIST_ALPHA_INNER, 6);
    expect(m.colors[7]).toBe(0);
    const dx = (m.positions[3] as number) - (m.positions[0] as number);
    const dz = (m.positions[5] as number) - (m.positions[2] as number);
    expect(Math.hypot(dx, dz)).toBeGreaterThanOrEqual(MIST_WIDTH_M - 1e-3);
  });
});

describe("world without the ground plate", () => {
  it("the ground is a deck inside the sky rim, plus a mist mesh on MAIN only", () => {
    const data = buildSceneData(buildSyntheticMaze({ cols: 3, rows: 3, spacing: 40, seed: 1 }));
    const scene = new Scene();
    buildWorld(scene, data, createMaterials());
    const deck = scene.getObjectByName("deck") as import("three").Mesh;
    expect(deck.scale.toArray()).toEqual([1, 1, 1]);
    expect(scene.getObjectByName("ground")).toBeUndefined();
    expect(scene.getObjectByName("mist")).toBeDefined();
  });
});
