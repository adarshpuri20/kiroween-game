// characters-feel-world task 5.5 (W.3), reworked in task 17.5 (V.4): screen-space stars along the galaxy band.
// Requirements 13.1 to 13.4. Orchestrator decision 2026-11-24 under Forest's standing approval (Forest's visual fix pass).
import { afterAll, describe, expect, it } from "vitest";
import { InstancedMesh, ShaderMaterial } from "three";
import { applyView, buildScene, disposeScene, updateScene } from "../../../../game/render3d/scene";
import {
  buildStarField, GLOW_EXTENT, STAR_COUNT, STAR_DEPTH, STAR_TWINKLE_RATE,
} from "../../../../game/render3d/world/star-field";
import {
  BAND_SHARE, GLOW_EVERY, layoutStars, STAR_PX_MAX, STAR_PX_MIN, STAR_TINTS,
} from "../../../../game/render3d/world/star-layout";
import { bandWeight } from "../../../../game/render3d/world/sky-colour";
import { distToHull, driftHull, hudBoxes, distToRect } from "../../../../game/render3d/world/moon-placement";
import { fitCameraToPoints, slabFitMargins, TILT_DEG } from "../../../../game/render3d/camera";
import { castleCorners } from "../../../../game/render3d/castle/castle-placement";
import { DEFAULT_CONFIG } from "../../../../game/config";
import { createRound, type GameState } from "../../../../game/sim/state";
import { buildMazeIndex } from "../../../../planner/maze-index";
import { buildSyntheticMaze } from "../../../support/synthetic-maze";
import { syntheticCity } from "../../../support/synthetic-city";

const SIZES = [[1080, 1785], [1920, 1080], [1280, 720], [1536, 864]] as const;

describe("layoutStars", () => {
  const canvas = { width: 1920, height: 1080 };

  it("is deterministic: the same seed and canvas give identical data, another seed does not", () => {
    const a = layoutStars(7, canvas), b = layoutStars(7, canvas);
    expect(Array.from(b.pos)).toEqual(Array.from(a.pos));
    expect(Array.from(b.rgb)).toEqual(Array.from(a.rgb));
    expect(Array.from(b.px)).toEqual(Array.from(a.px));
    expect(Array.from(layoutStars(8, canvas).pos)).not.toEqual(Array.from(a.pos));
  });

  it("spreads size, brightness and colour; sizes stay in 1.5..6 px; every 25th star is the glow kind", () => {
    const l = layoutStars(11, canvas);
    let glow = 0;
    const tints = new Set<number>();
    let minB = 9, maxB = 0;
    for (let i = 0; i < STAR_COUNT; i++) {
      expect(l.px[i]!).toBeGreaterThanOrEqual(STAR_PX_MIN - 1e-6);
      expect(l.px[i]!).toBeLessThanOrEqual(STAR_PX_MAX + 1e-6);
      expect(l.glow[i]).toBe(i % GLOW_EVERY === 0 ? 1 : 0);
      if (l.glow[i]) { glow++; expect(l.px[i]!).toBeGreaterThanOrEqual(4.5 - 1e-6); }
      const [r, g, b] = [l.rgb[i * 3]!, l.rgb[i * 3 + 1]!, l.rgb[i * 3 + 2]!];
      const peak = Math.max(r, g, b);
      minB = Math.min(minB, peak); maxB = Math.max(maxB, peak);
      STAR_TINTS.forEach((t, k) => { if (Math.abs(r / peak - t[0]) < 1e-5 && Math.abs(g / peak - t[1]) < 1e-5 && Math.abs(b / peak - t[2]) < 1e-5) tints.add(k); });
    }
    expect(glow).toBe(STAR_COUNT / GLOW_EVERY);
    expect(tints.size).toBe(4); // white, pale blue, soft violet, warm all occur
    expect(minB).toBeLessThan(0.55);
    expect(maxB).toBeCloseTo(1, 5);
    expect(new Set(Array.from(layoutStars(11, canvas).px, (x) => Math.round(x * 2))).size).toBeGreaterThan(6);
  });

  it("is at least 2x denser per unit area where the band is strong than where it is weak, at four viewports", () => {
    for (const [w, h] of SIZES) {
      const a = w / h;
      const l = layoutStars(3, { width: w, height: h });
      let strongN = 0, weakN = 0, strongA = 0, weakA = 0;
      const G = 60;
      for (let i = 0; i < G; i++) for (let j = 0; j < G; j++) {
        const bw = bandWeight((i + 0.5) / G, (j + 0.5) / G, a);
        if (bw > 0.5) strongA++; else if (bw < 0.1) weakA++;
      }
      for (let i = 0; i < STAR_COUNT; i++) {
        const bw = bandWeight(l.pos[i * 2]!, l.pos[i * 2 + 1]!, a);
        if (bw > 0.5) strongN++; else if (bw < 0.1) weakN++;
      }
      const ratio = strongN / strongA / (weakN / weakA);
      console.info(`STAR DENSITY ${w}x${h}: strong ${strongN}/${strongA} cells, weak ${weakN}/${weakA} cells, ratio ${ratio.toFixed(2)}`);
      expect(ratio).toBeGreaterThanOrEqual(2);
    }
  });

  it("keeps every star out of the HUD boxes and the covered hull when it can", () => {
    const rects = hudBoxes(canvas);
    const hull = [{ x: 600, y: 200 }, { x: 1300, y: 200 }, { x: 1300, y: 900 }, { x: 600, y: 900 }];
    const l = layoutStars(5, canvas, rects, [hull]);
    let bad = 0;
    for (let i = 0; i < STAR_COUNT; i++) {
      const x = l.pos[i * 2]! * canvas.width, y = (1 - l.pos[i * 2 + 1]!) * canvas.height;
      if (distToHull(x, y, hull) === 0 || rects.some((r) => distToRect(x, y, r) === 0)) bad++;
    }
    expect(bad).toBe(0);
    expect(BAND_SHARE).toBeGreaterThan(0.5);
  });
});

describe("buildStarField", () => {
  it("is one instanced mesh of STAR_COUNT unit quads with the screen-space attributes", () => {
    const f = buildStarField(7);
    expect(f.isInstancedMesh).toBe(true);
    expect(f.count).toBe(STAR_COUNT);
    expect(f.geometry.type).toBe("PlaneGeometry");
    for (const n of ["aSize", "aPhase", "aGlow"]) expect(f.geometry.getAttribute(n).count).toBe(STAR_COUNT);
    const m = f.instanceMatrix.array;
    for (let i = 0; i < STAR_COUNT; i++) {
      expect(m[i * 16 + 12]!).toBeGreaterThanOrEqual(0);
      expect(m[i * 16 + 12]!).toBeLessThanOrEqual(1);
      expect(m[i * 16 + 13]!).toBeGreaterThanOrEqual(0);
      expect(m[i * 16 + 13]!).toBeLessThanOrEqual(1);
    }
  });

  it("is never in front of scene geometry: depth-tested at the backdrop's far depth, no depth write", () => {
    const mat = buildStarField(1).material as ShaderMaterial;
    expect(mat.depthTest).toBe(true);
    expect(mat.depthWrite).toBe(false);
    expect(mat.fog).toBe(false);
    expect(mat.vertexShader).toContain(STAR_DEPTH.toFixed(5));
    expect(STAR_DEPTH).toBeLessThan(1);
    expect(GLOW_EXTENT).toBeGreaterThan(1);
  });
});

describe("stars in the live scene", () => {
  const maze = buildSyntheticMaze({ cols: 4, rows: 4, spacing: 60, seed: 5 });
  const handle = buildScene(maze, syntheticCity(maze));
  afterAll(() => disposeScene(handle));
  const stars = handle.scene.getObjectByName("stars") as InstancedMesh;

  it("has one STAR_COUNT-instance mesh with the star shader, drawn before the moon billboard, and no Points", () => {
    expect(stars.isInstancedMesh).toBe(true);
    expect(stars.count).toBe(STAR_COUNT);
    expect((stars.material as ShaderMaterial).isShaderMaterial).toBe(true);
    expect(stars.material).toBe(handle.materials.stars);
    const board = handle.scene.getObjectByName("moonBillboard")!;
    expect(board.renderOrder).toBeGreaterThan(stars.renderOrder);
    let points = 0;
    handle.scene.traverse((o) => { if ((o as { isPoints?: boolean }).isPoints) points++; });
    expect(points).toBe(0);
    expect(handle.materials.stars.uniforms.uViewportCss!.value).toBe(handle.viewportCss);
  });

  it("puts stars on screen at the four viewports, clear of the map hull and HUD boxes (counts reported)", () => {
    for (const [w, h] of SIZES) {
      const canvas = { width: w, height: h };
      const pose = fitCameraToPoints(handle.data.framePoints, canvas, slabFitMargins(canvas), TILT_DEG);
      applyView(handle, pose, canvas);
      const { position, scale } = handle.castle.placement;
      const slab = driftHull(pose, canvas, handle.data.slabFramePoints);
      const castle = driftHull(pose, canvas, castleCorners(position, scale));
      const rects = hudBoxes(canvas);
      const m = stars.instanceMatrix.array;
      let onScreen = 0, free = 0;
      for (let i = 0; i < STAR_COUNT; i++) {
        const x = m[i * 16 + 12]! * w, y = (1 - m[i * 16 + 13]!) * h;
        if (x < 0 || x > w || y < 0 || y > h) continue;
        onScreen++;
        if (distToHull(x, y, slab) > 0 && distToHull(x, y, castle) > 0 && !rects.some((r) => distToRect(x, y, r) === 0)) free++;
      }
      console.info(`STARS ${w}x${h}: on screen ${onScreen}/${STAR_COUNT}, in free sky (outside map, castle, HUD) ${free}`);
      expect(onScreen).toBe(STAR_COUNT);
      expect(free).toBeGreaterThan(0);
      expect(free / STAR_COUNT).toBeGreaterThan(0.9);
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
