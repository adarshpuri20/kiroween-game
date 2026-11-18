// characters-feel-world task 9.6 (Requirements 32.12, 32.13): the per-tier actor boost on the live scene graph.
// **Validates: Requirements 32.13**
import { afterAll, describe, expect, it } from "vitest";
import type { Color, MeshToonMaterial } from "three";
import { FACE_FRAGMENT, FACE_VERTEX } from "../../../../game/render3d/characters/faces/face-material";
import { OUTLINE_COLOUR } from "../../../../game/render3d/characters/outline";
import { RIM_STRENGTH } from "../../../../game/render3d/characters/rim";
import { HIGH_BOOST, outlineColourFor, outlineMixFor, setActorTier, TIER_BOOST } from "../../../../game/render3d/characters/tier-boost";
import { ACTOR_LIFT, RIM_UNIFORMS } from "../../../../game/render3d/characters/toon";
import { buildScene, disposeScene } from "../../../../game/render3d/scene";
import { buildSyntheticMaze } from "../../../support/synthetic-maze";
import { syntheticCity } from "../../../support/synthetic-city";

describe("tier boost table", () => {
  it("High keeps the task 3.7 values; Medium and Low are stronger on every term", () => {
    expect(HIGH_BOOST).toEqual({ lift: ACTOR_LIFT, rim: RIM_STRENGTH, outlineMix: 0, faceEdge: 0 });
    // Task 10.3: the 9.6 values are unchanged by 10.2 (the FC5 fix was the face in the ID frame, not the boost).
    // Task 11.2: Medium changed on purpose, Mummie's outline mix 0.45 -> 1 (outlineMixBy {2: 1}); Low and High unchanged.
    expect(TIER_BOOST.medium).toEqual({ lift: 1.8, rim: 0.75, outlineMix: 0.45, outlineMixBy: { 2: 1 }, faceEdge: 1 });
    expect(TIER_BOOST.low).toEqual({ lift: 1.8, rim: 0.75, outlineMix: 0.45, faceEdge: 1 });
    expect(TIER_BOOST.high).toBe(HIGH_BOOST);
    for (const t of ["medium", "low"] as const) {
      const b = TIER_BOOST[t];
      expect(b.lift).toBeGreaterThan(HIGH_BOOST.lift);
      expect(b.rim).toBeGreaterThan(HIGH_BOOST.rim);
      expect(b.outlineMix).toBeGreaterThan(0);
      expect(b.faceEdge).toBeGreaterThan(0);
    }
  });

  it("outline mix 0 is the dark outline colour", () => {
    expect(outlineColourFor(0, 0).getHexString()).toBe(OUTLINE_COLOUR.slice(1));
  });

  it("the face shader has the edge glow behind uEdge and the signature colour attribute", () => {
    expect(FACE_FRAGMENT).toContain("uniform float uEdge;");
    expect(FACE_FRAGMENT).toContain("if (uEdge <= 0.0) discard;");
    expect(FACE_FRAGMENT.match(/texture2D\(uAtlas/g)).toHaveLength(5);
    expect(FACE_VERTEX).toContain("attribute vec3 aEdge;");
  });
});

describe("setActorTier on a built scene", () => {
  const maze = buildSyntheticMaze({ cols: 4, rows: 4, spacing: 60, seed: 5 });
  const h = buildScene(maze, syntheticCity(maze));
  afterAll(() => {
    setActorTier(h, "high");
    disposeScene(h);
  });

  /** Runs the toon material's shader patch on a stub and returns the uniforms it installs. */
  function compiledUniforms(m: MeshToonMaterial): Record<string, { value: unknown }> {
    const shader = { uniforms: {} as Record<string, { value: unknown }>, fragmentShader: "void main() {\n#include <opaque_fragment>", vertexShader: "void main() {\n#include <begin_vertex>" };
    (m.onBeforeCompile as unknown as (s: typeof shader) => void)(shader);
    return shader.uniforms;
  }

  it.each(["medium", "low", "high"] as const)("tier %s: the materials in the scene graph carry the tier's lift, rim, outline mix and face edge", (tier) => {
    setActorTier(h, tier);
    const b = TIER_BOOST[tier];
    expect(h.faces.material.uniforms.uEdge!.value).toBe(b.faceEdge);
    expect(h.faces.mesh.geometry.getAttribute("aEdge")).toBeDefined();
    for (const rig of [h.woody, ...h.monsters]) {
      const u = compiledUniforms(rig.tintMaterials.normal);
      expect(u.uActorLift).toBe(RIM_UNIFORMS.uActorLift);
      expect(u.uActorLift!.value).toBe(b.lift);
      expect(u.uRimStrength!.value).toBe(b.rim);
    }
    h.monsters.forEach((m, k) => {
      const c = m.outlineMaterial.uniforms.uColour!.value as Color;
      expect(c.equals(outlineColourFor(k, outlineMixFor(b, k)))).toBe(true);
    });
    // Woody's outline stays dark at every tier.
    expect((h.woody.outlineMaterial.uniforms.uColour!.value as Color).getHexString()).toBe(OUTLINE_COLOUR.slice(1));
  });

  // Task 11.2, live path: the outline mix per tier and per monster (wolfy, drac, mummie, franky) in the scene graph.
  it.each([
    ["high", [0, 0, 0, 0]],
    ["medium", [0.45, 0.45, 1, 0.45]],
    ["low", [0.45, 0.45, 0.45, 0.45]],
  ] as const)("tier %s: the outline mixes per monster are pinned (%j)", (tier, mixes) => {
    setActorTier(h, tier);
    h.monsters.forEach((m, k) => {
      expect(outlineMixFor(TIER_BOOST[tier], k)).toBe(mixes[k]);
      expect((m.outlineMaterial.uniforms.uColour!.value as Color).equals(outlineColourFor(k, mixes[k]!))).toBe(true);
    });
  });

  it("Medium Mummie's outline is her signature colour; the other tiers and monsters keep their mixes", () => {
    setActorTier(h, "medium");
    const mummie = h.monsters[2]!.outlineMaterial.uniforms.uColour!.value as Color;
    expect(mummie.equals(outlineColourFor(2, 1))).toBe(true);
    expect(mummie.equals(outlineColourFor(2, 0.45))).toBe(false);
  });

  it("High after Medium restores the exact High values (no drift)", () => {
    setActorTier(h, "medium");
    setActorTier(h, "high");
    expect(RIM_UNIFORMS.uActorLift.value).toBe(ACTOR_LIFT);
    expect(RIM_UNIFORMS.uRimStrength.value).toBe(RIM_STRENGTH);
    expect(h.faces.material.uniforms.uEdge!.value).toBe(0);
    for (const m of h.monsters) expect((m.outlineMaterial.uniforms.uColour!.value as Color).getHexString()).toBe(OUTLINE_COLOUR.slice(1));
  });
});
