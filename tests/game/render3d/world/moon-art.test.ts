// characters-feel-world task 5.9 (W.6): painterly-neon moon art with a code-built fallback. Requirements 33.1, 33.3, 12.3.
import { afterAll, describe, expect, it, vi } from "vitest";
import { Vector3, type Mesh, type MeshStandardMaterial } from "three";
import { buildScene, disposeScene } from "../../../../game/render3d/scene";
import { fitCameraToPoints, projectToCanvas, slabFitMargins, TILT_DEG } from "../../../../game/render3d/camera";
import { introTiltDeg } from "../../../../game/render3d/intro";
import {
  applyMoonArt, loadMoonArt, MOON_ART_DISC, MOON_ART_URL, moonArtUrlFromGlob, moonDiscUvs, type MoonArtImage,
} from "../../../../game/render3d/world/moon-art";
import { MOON_POSITION } from "../../../../game/render3d/lighting";
import { buildSyntheticMaze } from "../../../support/synthetic-maze";
import { syntheticCity } from "../../../support/synthetic-city";

const VIEWPORTS = [
  { width: 1080, height: 1785 }, { width: 1920, height: 1080 }, { width: 1280, height: 720 }, { width: 1536, height: 864 },
];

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
});

describe("moonDiscUvs", () => {
  it("maps the sphere's rim circle inside the disc and its centre normal to the disc centre", () => {
    // Normal pointing at the view direction maps to the disc centre; a rim normal lands about one radius away.
    const v = new Vector3(0 - MOON_POSITION.x, 220 - MOON_POSITION.y, 260 - MOON_POSITION.z).normalize();
    const uv = moonDiscUvs([v.x, v.y, v.z]);
    expect(uv[0]).toBeCloseTo(MOON_ART_DISC.cx / MOON_ART_DISC.size, 5);
    expect(uv[1]).toBeCloseTo(1 - MOON_ART_DISC.cy / MOON_ART_DISC.size, 5);
    const rim = new Vector3().crossVectors(new Vector3(0, 1, 0), v).normalize();
    const r = moonDiscUvs([rim.x, rim.y, rim.z]);
    const d = Math.hypot(r[0]! - uv[0]!, r[1]! - uv[1]!) * MOON_ART_DISC.size;
    expect(d).toBeGreaterThan(MOON_ART_DISC.radius * 0.9);
    expect(d).toBeLessThanOrEqual(MOON_ART_DISC.radius);
  });
});

describe("moon art in the live scene", () => {
  const maze = buildSyntheticMaze({ cols: 4, rows: 4, spacing: 60, seed: 5 });
  const err = vi.spyOn(console, "error").mockImplementation(() => undefined);
  const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
  const handle = buildScene(maze, syntheticCity(maze));
  afterAll(() => { disposeScene(handle); err.mockRestore(); warn.mockRestore(); });

  it("missing-image path: no Image in Node builds the code-built moon, stars and sky with nothing logged", () => {
    const moon = handle.scene.getObjectByName("moon") as Mesh;
    expect(moon.userData.moonArt).toBeUndefined();
    expect(((moon.material as MeshStandardMaterial).map?.image as { width: number }).width).toBe(64);
    expect(handle.scene.getObjectByName("stars")).toBeDefined();
    expect(handle.scene.getObjectByName("skyDome")).toBeDefined();
    expect(err).not.toHaveBeenCalled();
    expect(warn).not.toHaveBeenCalled();
  });

  it("loader: no url or a failing image keeps the code-built map and logs nothing", () => {
    const moon = handle.scene.getObjectByName("moon") as Mesh;
    const mat = moon.material as MeshStandardMaterial;
    const before = mat.map;
    expect(loadMoonArt(moon, mat, () => new FakeImage(), null)).toBe(false);
    const img = new FakeImage();
    expect(loadMoonArt(moon, mat, () => img, "x.png")).toBe(true);
    img.onerror?.(undefined as never);
    expect(mat.map).toBe(before);
    expect(loadMoonArt(moon, mat, () => { throw new Error("no Image"); }, "x.png")).toBe(false);
    expect(err).not.toHaveBeenCalled();
  });

  it("image path: after load the moon is still the same lit sphere in the scene with the art as map, no new mesh", () => {
    const countMeshes = (): number => { let n = 0; handle.scene.traverse((o) => { if ((o as Mesh).isMesh) n++; }); return n; };
    const moon = handle.scene.getObjectByName("moon") as Mesh;
    const mat = moon.material as MeshStandardMaterial;
    const meshesBefore = countMeshes();
    const img = new FakeImage();
    expect(loadMoonArt(moon, mat, () => img, "moon.png")).toBe(true);
    img.onload?.(undefined as never);
    expect(moon.userData.moonArt).toBe(true);
    expect(mat.map?.image).toBe(img);
    expect(mat.emissiveMap).toBe(mat.map);
    expect(mat.emissiveIntensity).toBeGreaterThan(0.5);
    expect(moon.geometry.type).toBe("SphereGeometry");
    expect(moon.parent?.name).toBe("sky");
    expect(handle.scene.getObjectByName("moonHalo")).toBeDefined();
    expect(countMeshes()).toBe(meshesBefore);
    expect(err).not.toHaveBeenCalled();
    expect(() => applyMoonArt(moon, mat, img)).not.toThrow();
  });

  it("reports where the moon projects at the four reference viewports and at the intro tilts", () => {
    const moon = handle.scene.getObjectByName("moon") as Mesh;
    const p = moon.getWorldPosition(new Vector3());
    const rows: string[] = [];
    for (const v of VIEWPORTS) {
      const pose = fitCameraToPoints(handle.data.framePoints, v, slabFitMargins(v), TILT_DEG);
      const q = projectToCanvas(pose, v, { x: p.x, y: p.y, z: p.z });
      rows.push(`${v.width}x${v.height}: ${q ? `(${q.x.toFixed(0)}, ${q.y.toFixed(0)})` : "behind camera"}`);
      const onScreen = !!q && q.x >= 0 && q.x <= v.width && q.y >= 0 && q.y <= v.height;
      expect(onScreen, rows[rows.length - 1]).toBe(false);
    }
    console.log(`moon projection at TILT 35: ${rows.join("; ")}; intro tilt at progress 0.5 = ${introTiltDeg(0.5).toFixed(1)} deg`);
  });
});
