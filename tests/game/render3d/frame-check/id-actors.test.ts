// characters-feel-world task 15.10: the ID frame draws every actor mesh with the same vertex chain as its colour material,
// so no pixel an actor draws is classed as scenery (design F6.6). Mesh-list and vertex-chain parity.
// **Validates: Requirements 37.22**
import { afterAll, describe, expect, it } from "vitest";
import type { Mesh, ShaderMaterial } from "three";
import { ACTOR_CLASSES, CLASS_ID } from "../../../../game/render3d/frame-check/classes";
import {
  actorMeshPart, idActorMaterial, ID_GLOW_KEY, ID_RIGGED_KEY, rigOfObject,
} from "../../../../game/render3d/frame-check/id-actors";
import { RIGGED_GLSL, TWIST_GLSL } from "../../../../game/render3d/characters/rig-glsl";
import { buildScene, disposeScene } from "../../../../game/render3d/scene";
import { buildSyntheticMaze } from "../../../support/synthetic-maze";
import { syntheticCity } from "../../../support/synthetic-city";

describe("ID actor materials", () => {
  const maze = buildSyntheticMaze({ cols: 4, rows: 4, spacing: 60, seed: 5 });
  const h = buildScene(maze, syntheticCity(maze));
  afterAll(() => disposeScene(h));
  const rigs = [h.woody, ...h.monsters];
  const rigMap = new Map(rigs.map((r) => [r.root, r] as const));

  const meshesOf = (root: typeof h.woody.root): Mesh[] => {
    const out: Mesh[] = [];
    root.traverse((o) => { if ((o as Mesh).isMesh) out.push(o as Mesh); });
    return out;
  };

  it("every mesh under an actor root is a body, glow or outline part (a new mesh needs an ID material)", () => {
    for (const r of rigs) {
      const meshes = meshesOf(r.root);
      expect(meshes.length).toBeGreaterThan(0);
      for (const m of meshes) {
        expect(actorMeshPart(m.name), m.name).not.toBeNull();
        expect(rigOfObject(m, rigMap)).toBe(r);
      }
    }
  });

  it("the body ID material compiles the colour material's rigged chain and shares the rig uniforms", () => {
    rigs.forEach((r, k) => {
      const body = meshesOf(r.root).find((m) => actorMeshPart(m.name) === "body")!;
      const id = CLASS_ID[ACTOR_CLASSES[k]!];
      const m = idActorMaterial("body", body.material as never, r.rig, id);
      const shader = { uniforms: {} as Record<string, unknown>, vertexShader: "void main() {\n#include <begin_vertex>" };
      m.onBeforeCompile(shader as never, null as never);
      expect(shader.vertexShader).toContain(RIGGED_GLSL);
      expect(shader.vertexShader).toContain("vec3 transformed = rigged(vec3(position));");
      for (const key of ["uLimb", "uTail", "uEar", "uTwist", "uTwistY", "uFwdZ"] as const) expect(shader.uniforms[key]).toBe(r.rig[key]);
      expect(m.customProgramCacheKey()).toBe(ID_RIGGED_KEY);
      m.dispose();
    });
  });

  it("the glow ID material compiles the twist chunk and shares the twist uniforms", () => {
    const r = h.monsters[0]!;
    const glow = meshesOf(r.root).find((m) => actorMeshPart(m.name) === "glow")!;
    const m = idActorMaterial("glow", glow.material as never, r.rig, CLASS_ID.actorWolfy);
    const shader = { uniforms: {} as Record<string, unknown>, vertexShader: "void main() {\n#include <begin_vertex>" };
    m.onBeforeCompile(shader as never, null as never);
    expect(shader.vertexShader).toContain(TWIST_GLSL);
    expect(shader.vertexShader).toContain("twisted(vec3(position))");
    expect(shader.uniforms.uTwist).toBe(r.rig.uTwist);
    expect(m.customProgramCacheKey()).toBe(ID_GLOW_KEY);
    m.dispose();
  });

  it("the outline ID material keeps the real hull vertex shader, uniforms and side, and writes the class", () => {
    rigs.forEach((r, k) => {
      const real = r.outlineMaterial;
      const m = idActorMaterial("outline", real, r.rig, CLASS_ID[ACTOR_CLASSES[k]!]) as ShaderMaterial;
      expect(m.vertexShader).toBe(real.vertexShader);
      expect(m.side).toBe(real.side);
      for (const key of Object.keys(real.uniforms)) expect(m.uniforms[key], key).toBe(real.uniforms[key]);
      expect(m.uniforms.uId!.value).toBeCloseTo(CLASS_ID[ACTOR_CLASSES[k]!] / 255, 6);
      m.dispose();
    });
  });
});
