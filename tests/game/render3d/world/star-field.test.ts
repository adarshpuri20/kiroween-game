// characters-feel-world task 5.5 (W.3): the refined star field. Requirements 13.1 to 13.4.
import { afterAll, describe, expect, it } from "vitest";
import { InstancedMesh, ShaderMaterial } from "three";
import { buildScene, disposeScene, updateScene } from "../../../../game/render3d/scene";
import {
  BIG_STAR_EVERY, buildStarField, STAR_COUNT, STAR_FIELD_RADIUS, STAR_SCALE_MAX, STAR_SCALE_MIN, starPixelSize,
  STAR_TWINKLE_RATE,
} from "../../../../game/render3d/world/star-field";
import { fitCamera, projectToCanvas, RENDER3D_MARGIN, TILT_DEG } from "../../../../game/render3d/camera";
import { DEFAULT_CONFIG } from "../../../../game/config";
import { createRound, type GameState } from "../../../../game/sim/state";
import { buildMazeIndex } from "../../../../planner/maze-index";
import { buildSyntheticMaze } from "../../../support/synthetic-maze";
import { syntheticCity } from "../../../support/synthetic-city";

const scaleOf = (a: ArrayLike<number>, i: number): number => Math.hypot(a[i * 16]!, a[i * 16 + 1]!, a[i * 16 + 2]!);

describe("buildStarField", () => {
  it("is 400 instanced unit quads on the upper hemisphere", () => {
    const f = buildStarField(7);
    expect(f.isInstancedMesh).toBe(true);
    expect(f.count).toBe(STAR_COUNT);
    expect(f.geometry.type).toBe("PlaneGeometry");
    const m = f.instanceMatrix.array;
    for (let i = 0; i < STAR_COUNT; i++) {
      const [x, y, z] = [m[i * 16 + 12]!, m[i * 16 + 13]!, m[i * 16 + 14]!];
      expect(Math.hypot(x, y, z)).toBeCloseTo(STAR_FIELD_RADIUS, 2);
      expect(y).toBeGreaterThan(0);
    }
  });

  it("gives the same matrices, colours and phases for the same seed, different ones for another", () => {
    const a = buildStarField(7);
    const b = buildStarField(7);
    expect(Array.from(b.instanceMatrix.array)).toEqual(Array.from(a.instanceMatrix.array));
    expect(Array.from(b.instanceColor!.array)).toEqual(Array.from(a.instanceColor!.array));
    expect(Array.from(b.geometry.getAttribute("aPhase").array)).toEqual(Array.from(a.geometry.getAttribute("aPhase").array));
    expect(Array.from(buildStarField(8).instanceMatrix.array)).not.toEqual(Array.from(a.instanceMatrix.array));
  });

  it("has scales in [0.5, 3.0], exactly 20 large (2.5 to 3.0) and brighter, and no star under 2 px", () => {
    const f = buildStarField(11);
    const m = f.instanceMatrix.array;
    const col = f.instanceColor!.array;
    let big = 0;
    for (let i = 0; i < STAR_COUNT; i++) {
      const s = scaleOf(m, i);
      expect(s).toBeGreaterThanOrEqual(STAR_SCALE_MIN - 1e-6);
      expect(s).toBeLessThanOrEqual(STAR_SCALE_MAX + 1e-6);
      expect(starPixelSize(s)).toBeGreaterThanOrEqual(2 - 1e-6);
      if (s >= 2.5 - 1e-6) {
        big++;
        expect(i % BIG_STAR_EVERY).toBe(0);
        expect(col[i * 3]!).toBeGreaterThan(col[(i + 1) * 3]!);
      }
    }
    expect(big).toBe(STAR_COUNT / BIG_STAR_EVERY);
    expect(starPixelSize(STAR_SCALE_MIN)).toBe(2);
    expect(starPixelSize(STAR_SCALE_MAX)).toBe(7);
  });
});

describe("stars in the live scene", () => {
  const maze = buildSyntheticMaze({ cols: 4, rows: 4, spacing: 60, seed: 5 });
  const handle = buildScene(maze, syntheticCity(maze));
  afterAll(() => disposeScene(handle));
  const stars = handle.scene.getObjectByName("stars") as InstancedMesh;

  it("has one 400-instance mesh with the star shader and no Points object left", () => {
    expect(stars.isInstancedMesh).toBe(true);
    expect(stars.count).toBe(400);
    expect((stars.material as ShaderMaterial).isShaderMaterial).toBe(true);
    expect(stars.material).toBe(handle.materials.stars);
    let points = 0;
    handle.scene.traverse((o) => { if ((o as { isPoints?: boolean }).isPoints) points++; });
    expect(points).toBe(0);
    expect(handle.materials.stars.uniforms.uViewportCss!.value).toBe(handle.viewportCss);
  });

  it("projects at the four reference viewports; every on-screen star is at least 2 px (reported)", () => {
    const sky = handle.scene.getObjectByName("sky")!;
    const m = stars.instanceMatrix.array;
    for (const [w, h] of [[1080, 1785], [1920, 1080], [1280, 720], [1536, 864]] as const) {
      const size = { width: w, height: h };
      const pose = fitCamera(handle.data.extent, size, RENDER3D_MARGIN, TILT_DEG);
      let on = 0;
      let minPx = Infinity;
      let maxPx = 0;
      for (let i = 0; i < STAR_COUNT; i++) {
        const p = projectToCanvas(pose, size, {
          x: sky.position.x + m[i * 16 + 12]!, y: sky.position.y + m[i * 16 + 13]!, z: sky.position.z + m[i * 16 + 14]!,
        });
        if (!p || p.x < 0 || p.y < 0 || p.x > w || p.y > h) continue;
        on++;
        const px = starPixelSize(scaleOf(m, i));
        minPx = Math.min(minPx, px);
        maxPx = Math.max(maxPx, px);
      }
      console.info(`STARS ${w}x${h}: on screen ${on}/${STAR_COUNT}, px ${on ? `${minPx}..${maxPx}` : "n/a"}`);
      if (on > 0) expect(minPx).toBeGreaterThanOrEqual(2);
    }
  });

  it("twinkles with time and holds uTime at 0 under Reduce_Motion", () => {
    const base = createRound({ maze, index: buildMazeIndex(maze), config: DEFAULT_CONFIG }, 0);
    const later: GameState = { ...base, tick: base.tick + 120 };
    const u = handle.materials.stars.uniforms.uTime!;
    updateScene(handle, later, later, 0, true, later.tick);
    expect(u.value).toBe(0);
    updateScene(handle, later, later, 0, false, later.tick);
    expect(u.value).toBeCloseTo((later.tick / DEFAULT_CONFIG.tickRate) * STAR_TWINKLE_RATE, 9);
    expect(u.value).toBeGreaterThan(0);
    updateScene(handle, later, later, 0, true, later.tick);
    expect(u.value).toBe(0);
  });
});
