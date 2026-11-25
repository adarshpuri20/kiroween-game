// characters-feel-world tasks 5.9 and 17.3: painted moon art, billboard swap and the code-built fallback.
// Requirements 33.1, 33.3, 12.1, 12.2.
// Task 17.3 changed what the old tests pinned: the art used to be mapped onto the sphere with re-projected UVs
// (`moonDiscUvs`, `applyMoonArt`) and the test asserted the moon projects OFF screen. Both are gone on purpose: the art is
// now the map of a camera-facing billboard, and its on-screen rules live in moon-placement.test.ts.
import { afterAll, describe, expect, it, vi } from "vitest";
import type { Mesh, MeshStandardMaterial, ShaderMaterial } from "three";
import { buildScene, disposeScene } from "../../../../game/render3d/scene";
import { loadMoonArt, MOON_ART_DISC, MOON_ART_URL, moonArtUrlFromGlob, type MoonArtImage } from "../../../../game/render3d/world/moon-art";
import { buildSyntheticMaze } from "../../../support/synthetic-maze";
import { syntheticCity } from "../../../support/synthetic-city";

class FakeImage implements MoonArtImage {
  onload: ((ev: never) => unknown) | null = null;
  onerror: ((ev: never) => unknown) | null = null;
  src = "";
  width = 515;
  height = 515;
}

describe("moonArtUrlFromGlob", () => {
  it("returns null for no match or a non-string value, else the url", () => {
    expect(moonArtUrlFromGlob({})).toBeNull();
    expect(moonArtUrlFromGlob({ a: 5 })).toBeNull();
    expect(moonArtUrlFromGlob({ a: "x.png" })).toBe("x.png");
    expect(MOON_ART_URL).toMatch(/moon_1903_alpha.*\.png|^data:/);
  });

  it("knows the disc inside the 515 px image", () => {
    expect(MOON_ART_DISC).toEqual({ size: 515, cx: 254, cy: 262, radius: 123 });
  });
});

describe("moon art in the live scene", () => {
  const maze = buildSyntheticMaze({ cols: 4, rows: 4, spacing: 60, seed: 5 });
  const err = vi.spyOn(console, "error").mockImplementation(() => undefined);
  const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
  const handle = buildScene(maze, syntheticCity(maze));
  afterAll(() => { disposeScene(handle); err.mockRestore(); warn.mockRestore(); });
  const sphere = (): Mesh => handle.scene.getObjectByName("moon") as Mesh;
  const board = (): Mesh => handle.scene.getObjectByName("moonBillboard") as Mesh;

  it("missing-image path: no Image in Node keeps the code-built sphere, hides the billboard, logs nothing", () => {
    expect(sphere().visible).toBe(true);
    expect(((sphere().material as MeshStandardMaterial).map?.image as { width: number }).width).toBe(64);
    expect(board().visible).toBe(false);
    expect(handle.scene.getObjectByName("moonHalo")).toBeUndefined();
    expect(handle.scene.getObjectByName("stars")).toBeDefined();
    expect(handle.scene.getObjectByName("skyBackdrop")).toBeDefined();
    expect(err).not.toHaveBeenCalled();
    expect(warn).not.toHaveBeenCalled();
  });

  it("loader: no url makes no request; a failing image keeps the sphere; a throwing factory returns false", () => {
    expect(loadMoonArt(sphere(), board(), () => { throw new Error("must not be called"); }, null)).toBe(false);
    const img = new FakeImage();
    expect(loadMoonArt(sphere(), board(), () => img, "x.png")).toBe(true);
    expect(img.src).toBe("x.png");
    img.onerror?.(undefined as never);
    expect(sphere().visible).toBe(true);
    expect(board().visible).toBe(false);
    expect(loadMoonArt(sphere(), board(), () => { throw new Error("no Image"); }, "x.png")).toBe(false);
    expect(err).not.toHaveBeenCalled();
  });

  it("billboard material: one call, depth-tested behind everything, no depth write, not fogged, nothing animated", () => {
    const m = board().material as ShaderMaterial;
    expect(m.depthTest).toBe(true);
    expect(m.depthWrite).toBe(false);
    expect(m.fog).toBe(false);
    expect(m.transparent).toBe(true);
    expect(Object.keys(m.uniforms).some((k) => /time/i.test(k))).toBe(false); // static, so Reduce_Motion has nothing to switch off
    expect(m.vertexShader).toContain("0.99999"); // clip depth at the far end: the map, castle and characters are in front
    expect(m.uniforms.uGlowAlpha!.value).toBeLessThanOrEqual(0.5);
    expect(board().parent?.name).toBe("sky");
  });

  it("image path: after load, with no fit yet, the sphere stays and the art is in the material; no extra mesh, nothing logged", () => {
    const countMeshes = (): number => { let n = 0; handle.scene.traverse((o) => { if ((o as Mesh).isMesh) n++; }); return n; };
    const meshesBefore = countMeshes();
    const img = new FakeImage();
    expect(loadMoonArt(sphere(), board(), () => img, "moon.png")).toBe(true);
    img.onload?.(undefined as never);
    // No camera fit has run yet, so there is no placement: the art is ready, the quad stays hidden, the sphere stays.
    expect(board().visible).toBe(false);
    expect(sphere().visible).toBe(true);
    expect((board().material as ShaderMaterial).uniforms.uMap!.value).not.toBeNull();
    expect(countMeshes()).toBe(meshesBefore);
    expect(err).not.toHaveBeenCalled();
  });
});
