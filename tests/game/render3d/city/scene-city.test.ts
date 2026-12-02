// visual-city-shape task 14.1: the city build wired into the scene (Requirements 4.6, 11.1, 13.1 to 13.5, 14.6).
// The real buildings file is not committed yet, so footprints are synthetic blocks pushed through the production pipeline.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { fitCameraToPoints, projectToCanvas, slabFitMargins, TILT_DEG } from "../../../../game/render3d/camera";
import { DETAIL } from "../../../../game/render3d/city/detail-config";
import { keepFootprints } from "../../../../game/render3d/city/scene-city";
import type { Ring } from "../../../../game/render3d/city/ring";
import { buildScene, setCityTier } from "../../../../game/render3d/scene";
import { buildSceneData } from "../../../../game/render3d/scene-data";
import { buildSyntheticMaze } from "../../../support/synthetic-maze";
import { syntheticCity } from "../../../support/synthetic-city";
import { gaslampAvailable, gaslampMaze, gaslampName } from "../../../support/gaslamp";
import { TEST_VIEWPORTS } from "../../../support/test-viewports";

const maze = buildSyntheticMaze({ cols: 4, rows: 4, spacing: 60, seed: 3 });
const SLAB_FILL_MIN: Record<string, number> = { "1280x720": 0.787, "1920x1080": 0.837, "1080x1729": 0.922, "1536x864": 0.812 };
const sq = (x: number, size: number): Ring => [[x, 0], [x + size, 0], [x + size, size], [x, size]];

describe("scene data with and without a city", () => {
  it("DETAIL is the setting measured on the real footprints (task 17.2)", () => {
    expect(DETAIL).toEqual({ facade: 0, treeScale: 1, footprintKeep: 1 });
  });

  it("city = null: streets, slab and trees only", () => {
    const d = buildSceneData(maze, null);
    expect(d.city).toBeNull();
    expect(d.slab.outline.length).toBeGreaterThan(2);
    expect(d.slab.deck.positions.length).toBeGreaterThan(0);
    expect(d.trees.length).toBeGreaterThan(0);
    expect(d.framePoints.length).toBeGreaterThan(0);
    const h = buildScene(maze, null);
    for (const n of ["walls", "wallsLow", "roofs", "roofsLow"]) expect(h.scene.getObjectByName(n), n).toBeUndefined();
    expect(h.occluders).toEqual([]);
  });

  it("a city adds walls, roofs and windows; heights never exceed the raw height", () => {
    const d = buildSceneData(maze, syntheticCity(maze));
    expect(d.city).not.toBeNull();
    const c = d.city!;
    expect(c.footprints.length).toBeGreaterThan(0);
    expect(c.walls.positions.length).toBeGreaterThan(0);
    expect(c.roofs.indices.length).toBeGreaterThan(0);
    expect(c.windows.windowCount).toBeGreaterThan(0);
    for (const f of c.footprints) expect(f.height).toBe(Math.min(f.rawHeight, 45));
  });

  it("is deterministic: same maze and city give identical buffers", () => {
    const a = buildSceneData(maze, syntheticCity(maze));
    const b = buildSceneData(maze, syntheticCity(maze));
    expect(Array.from(a.city!.walls.positions)).toEqual(Array.from(b.city!.walls.positions));
    expect(Array.from(a.city!.roofs.positions)).toEqual(Array.from(b.city!.roofs.positions));
    expect(Array.from(a.slab.deck.positions)).toEqual(Array.from(b.slab.deck.positions));
    expect(a.trees).toEqual(b.trees);
    expect(a.framePoints).toEqual(b.framePoints);
  });
});

describe("keepFootprints (footprintKeep lever)", () => {
  const list = [
    { id: 1, sub: 0, ring: sq(0, 10) },
    { id: 2, sub: 0, ring: sq(0, 4) },
    { id: 3, sub: 0, ring: sq(0, 6) },
    { id: 4, sub: 0, ring: sq(0, 4) },
  ];
  it("keeps everything at 1", () => {
    expect(keepFootprints(list, 1)).toEqual(list);
  });
  it("drops the smallest area first, then the lowest id, and keeps input order", () => {
    expect(keepFootprints(list, 0.5).map((b) => b.id)).toEqual([1, 3]);
    expect(keepFootprints(list, 0.75).map((b) => b.id)).toEqual([1, 3, 4]);
  });
});

describe("tier effects on the city", () => {
  it("Low hides the trees and removes the window table; High brings both back", () => {
    const h = buildScene(maze, syntheticCity(maze));
    const wall = h.materials.wall;
    expect(wall.uniforms.uLitTable).toBeDefined();
    setCityTier(h, "low");
    expect(h.trees?.visible).toBe(false);
    expect(wall.uniforms.uLitTable).toBeUndefined();
    expect(wall.defines).not.toHaveProperty("USE_WINDOW_TABLE");
    setCityTier(h, "high");
    expect(h.trees?.visible).toBe(true);
    expect(wall.uniforms.uLitTable).toBeDefined();
    expect(wall.defines).toHaveProperty("USE_WINDOW_TABLE");
  });
});

describe("slab framing (replaces the extent fill thresholds)", () => {
  it.skipIf(!gaslampAvailable)(gaslampName("every frame point sits inside the margins at every Test_Viewport"), () => {
    if (!gaslampMaze) return;
    const d = buildSceneData(gaslampMaze, syntheticCity(gaslampMaze));
    for (const v of TEST_VIEWPORTS) {
      const canvas = { width: v.width, height: v.height };
      const m = slabFitMargins(canvas);
      const pose = fitCameraToPoints(d.framePoints, canvas, m, TILT_DEG);
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (const p of d.framePoints) {
        const q = projectToCanvas(pose, canvas, p)!;
        expect(q.x).toBeGreaterThanOrEqual(m.side - 1e-6);
        expect(q.x).toBeLessThanOrEqual(canvas.width - m.side + 1e-6);
        expect(q.y).toBeGreaterThanOrEqual(m.top - 1e-6);
        expect(q.y).toBeLessThanOrEqual(canvas.height - m.bottom + 1e-6);
        minX = Math.min(minX, q.x); maxX = Math.max(maxX, q.x); minY = Math.min(minY, q.y); maxY = Math.max(maxY, q.y);
      }
      const fill = Math.max((maxX - minX) / canvas.width, (maxY - minY) / canvas.height);
      console.info(`slab fill ${v.width}x${v.height}: ${fill.toFixed(3)}`);
      // visual-gothic-tracking task 4.2: re-derived for CAMERA_FIT_MODE "slab" (slab bottom and ground points
      // only), measured on the Gaslamp Stage with synthetic blocks: 0.797 / 0.847 / 0.932 / 0.822.
      // Threshold = measured minus 0.01. (The old "roofs" values were 0.799 / 0.850 / 0.931 / 0.825.)
      expect(fill, `${v.width}x${v.height}`).toBeGreaterThanOrEqual(SLAB_FILL_MIN[`${v.width}x${v.height}`] ?? 0.79);
    }
  });
});

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? sources(p) : p.endsWith(".ts") ? [p] : [];
  });
}

describe("synthetic city code is gone", () => {
  it("no game source mentions the removed symbols", () => {
    const banned = /OCCLUSION_TAN|setbackMask|groupFootprints|MAX_BUILDING_HEIGHT|rectsToRings|footprintRects|\bbuildBuildings\b|mergeBuildingGeometry/;
    const offenders = sources(join(process.cwd(), "game")).filter((f) => banned.test(readFileSync(f, "utf8")));
    expect(offenders).toEqual([]);
  });

  it("the synthetic modules no longer exist", () => {
    const names = sources(join(process.cwd(), "game", "render3d")).map((f) => f.replace(/\\/g, "/"));
    expect(names.some((f) => f.endsWith("render3d/buildings.ts") || f.endsWith("render3d/footprints.ts"))).toBe(false);
  });
});
