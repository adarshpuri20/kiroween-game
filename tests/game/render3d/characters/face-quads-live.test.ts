// characters-feel-world task 9.3 (F.3): live-path check of the head quads. Builds the real scene and runs updateScene.
// **Validates: Requirements 32.4, 32.5, 32.6, 32.7**
import { afterAll, describe, expect, it } from "vitest";
import type { InstancedMesh, ShaderMaterial } from "three";
import { DEFAULT_CONFIG } from "../../../../game/config";
import { loadFaceAtlas } from "../../../../game/render3d/characters/faces/face-atlas";
import { faceUv } from "../../../../game/render3d/characters/faces/face-layout";
import { FACE_COUNT, setFaceAtlas } from "../../../../game/render3d/characters/faces/face-quads";
import { AO, BLOOM, MAIN, OCCLUDER } from "../../../../game/render3d/pipeline/layers";
import { buildScene, disposeScene, updateScene } from "../../../../game/render3d/scene";
import { createRound, type GameState } from "../../../../game/sim/state";
import { buildMazeIndex } from "../../../../planner/maze-index";
import { buildSyntheticMaze } from "../../../support/synthetic-maze";
import { syntheticCity } from "../../../support/synthetic-city";

const maze = buildSyntheticMaze({ cols: 4, rows: 4, spacing: 60, seed: 3 });
const handle = buildScene(maze, syntheticCity(maze));
const base = createRound({ maze, index: buildMazeIndex(maze), config: DEFAULT_CONFIG }, 0);
const out: GameState = { ...base, monsters: base.monsters.map((m) => ({ ...m, denWait: 0, released: true })) };
const scared: GameState = { ...out, timers: { ...out.timers, frightened: 400 } };

afterAll(() => disposeScene(handle));

function cellOf(k: number): number[] {
  const a = handle.faces.cell;
  return [a.getX(k), a.getY(k), a.getZ(k), a.getW(k)];
}
function expectUv(k: number, variant: 0 | 1): void {
  const uv = faceUv(k, variant);
  const got = cellOf(k);
  [uv.u0, uv.v0, uv.du, uv.dv].forEach((v, i) => expect(got[i]).toBeCloseTo(v, 5));
}

describe("head quads on the live path (buildScene + updateScene)", () => {
  it("one instanced mesh with one shared material is in the scene graph, main pass only", () => {
    const found: InstancedMesh[] = [];
    handle.scene.traverse((o) => { if (o.name === "actorFaces") found.push(o as InstancedMesh); });
    expect(found).toHaveLength(1);
    const mesh = found[0]!;
    expect(mesh.isInstancedMesh).toBe(true);
    expect(mesh.count).toBe(FACE_COUNT);
    expect((mesh.material as ShaderMaterial).isShaderMaterial).toBe(true);
    expect(mesh.layers.mask).toBe(MAIN);
    expect(mesh.layers.mask & (BLOOM | OCCLUDER | AO)).toBe(0); // adds nothing to the Bloom_Set
    expect(mesh.castShadow).toBe(false);
  });

  it("uses the placeholder texture at build time, then the atlas raster fallback without logging", async () => {
    const before = handle.faces.material.uniforms.uAtlas!.value as { image: { width: number } };
    expect(before.image.width).toBe(1);
    const atlas = await loadFaceAtlas({}, () => Promise.reject(new Error("no")), { createCanvas: () => null });
    setFaceAtlas(handle.faces, atlas);
    expect(atlas.mode).toBe("raster");
    expect((handle.faces.material.uniforms.uAtlas!.value as { image: { width: number } }).image.width).toBe(512);
    expect(handle.faces.gains[0]).toBeGreaterThan(0);
  });

  it("samples the normal cell, and the frightened cell while a monster is frightened", () => {
    updateScene(handle, out, out, 0, true, 0);
    for (let k = 0; k < FACE_COUNT; k++) expectUv(k, 0);
    updateScene(handle, scared, scared, 0, true, 1);
    expectUv(0, 0); // Woody is never frightened
    for (let k = 1; k < FACE_COUNT; k++) expectUv(k, 1);
    updateScene(handle, out, out, 0, true, 2);
    for (let k = 1; k < FACE_COUNT; k++) expectUv(k, 0);
  });

  it("Reduce_Motion gives no wobble; the wobble moves otherwise", () => {
    updateScene(handle, scared, scared, 0, true, 5);
    for (let k = 0; k < FACE_COUNT; k++) expect(handle.faces.roll.getX(k)).toBe(0);
    updateScene(handle, scared, scared, 0, false, 5);
    expect(handle.faces.roll.getX(1)).not.toBe(0);
    expect(handle.faces.roll.getX(0)).toBe(0);
  });

  it("quads sit on the heads and have a size; the death-beat grade reaches them through the main pass", () => {
    updateScene(handle, out, out, 0, true, 0);
    const m = handle.faces.mesh.instanceMatrix;
    for (let k = 0; k < FACE_COUNT; k++) {
      expect(m.array[k * 16]).toBeGreaterThan(1); // size in metres
      expect(m.array[k * 16 + 13]).toBeGreaterThan(1); // head height above the ground
    }
    // No face-only grey path: the quads are drawn in the main pass, which the grade pass (High, Medium) and the
    // vignette wash (Low) process as a whole.
    expect(handle.faces.material.uniforms.uGrey).toBeUndefined();
    expect(handle.faces.material.toneMapped).toBe(true);
    expect((handle.faces.material as ShaderMaterial).fragmentShader).toContain("colorspace_fragment");
  });
});
