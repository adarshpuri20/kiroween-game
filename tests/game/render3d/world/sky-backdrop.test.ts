// characters-feel-world task 17.4 (V.3): painted gradient sky with a galaxy band.
// Requirements 12, 13 (visible sky), 14.6 (draw calls), readability (HUD text contrast >= 4.5:1).
import { afterAll, describe, expect, it } from "vitest";
import type { Mesh, ShaderMaterial } from "three";
import { badgeRect, hudRects, type Rect } from "../../../../game/render/layout";
import { palette, relativeLuminance as hexLuminance } from "../../../../game/render/palette";
import { buildScene, disposeScene } from "../../../../game/render3d/scene";
import { acesFilmic } from "../../../../game/render3d/pipeline/shading-model";
import { relativeLuminance } from "../../../../game/render3d/visibility";
import { BACKDROP_RENDER_ORDER } from "../../../../game/render3d/world/sky-backdrop";
import { bandWeight, skyColourAt } from "../../../../game/render3d/world/sky-colour";
import { buildSyntheticMaze } from "../../../support/synthetic-maze";
import { syntheticCity } from "../../../support/synthetic-city";

const lum = (u: number, v: number, aspect: number): number => relativeLuminance(acesFilmic(skyColourAt(u, v, aspect)));
const SIZES = [[1080, 1785], [1920, 1080], [1280, 720], [1536, 864]] as const;

describe("sky colour (CPU mirror of the shader)", () => {
  it("is navy at the top and glows violet/magenta at the bottom, in portrait and landscape", () => {
    for (const [w, h] of SIZES) {
      const a = w / h;
      const top = skyColourAt(0.5, 1, a), bottom = skyColourAt(0.5, 0, a);
      expect(top[2]).toBeGreaterThan(top[0]); // blue-dominant overhead
      expect(top[2]).toBeGreaterThan(top[1]);
      expect(bottom[0]).toBeGreaterThan(top[0] * 2); // red (magenta) rises toward the bottom
      expect(lum(0.5, 0, a)).toBeGreaterThan(lum(0.5, 1, a));
    }
  });

  it("has a diagonal galaxy band: stronger on the axis than 0.4 screen heights off it, and deterministic", () => {
    const a = 16 / 9;
    // axis point at px = 0 rises with the band angle; step perpendicular by 0.4 height.
    const on = bandWeight(0.5, 0.55, a), off = bandWeight(0.5, 0.55 + 0.45, a);
    expect(on).toBeGreaterThan(0.1);
    expect(on).toBeGreaterThan(off * 3);
    expect(bandWeight(0.37, 0.61, a)).toBe(bandWeight(0.37, 0.61, a));
    expect(skyColourAt(0.2, 0.3, a)).toEqual(skyColourAt(0.2, 0.3, a));
  });

  it("is soft: neighbouring samples one pixel apart differ by less than 2% (no hard bands)", () => {
    const a = 16 / 9;
    for (let i = 0; i < 40; i++) {
      const u = 0.02 + i * 0.024, v = 0.1 + (i % 7) * 0.12;
      const c0 = skyColourAt(u, v, a), c1 = skyColourAt(u + 1 / 1920, v, a);
      for (let k = 0; k < 3; k++) expect(Math.abs(c0[k]! - c1[k]!)).toBeLessThan(0.02);
    }
  });
});

describe("HUD text contrast over the backdrop (>= 4.5:1)", () => {
  const textLum = hexLuminance(palette.text);
  for (const [w, h] of SIZES) {
    it(`${w}x${h}`, () => {
      const canvas = { width: w, height: h };
      const r = hudRects(canvas);
      const attribution: Rect = { x: w - 12 - (15 * 14 * 0.65 + 100), y: h - 12 - 20, width: 15 * 14 * 0.65 + 100, height: 20 };
      const boxes = [r.score, r.highScore, r.stageName, r.timers, r.lives, badgeRect(canvas), attribution];
      let worst = 0;
      for (const b of boxes) {
        for (let i = 0; i <= 8; i++) for (let j = 0; j <= 4; j++) {
          const u = (b.x + (b.width * i) / 8) / w, v = 1 - (b.y + (b.height * j) / 4) / h;
          worst = Math.max(worst, lum(u, v, w / h));
        }
      }
      const ratio = (textLum + 0.05) / (worst + 0.05);
      expect(ratio).toBeGreaterThanOrEqual(4.5);
    });
  }
});

describe("backdrop in the live scene", () => {
  const maze = buildSyntheticMaze({ cols: 4, rows: 4, spacing: 60, seed: 5 });
  const handle = buildScene(maze, syntheticCity(maze));
  afterAll(() => disposeScene(handle));
  const get = (n: string): Mesh => handle.scene.getObjectByName(n) as Mesh;

  it("the old dome is gone; the backdrop and the stars are present", () => {
    expect(handle.scene.getObjectByName("skyDome")).toBeUndefined();
    expect(get("skyBackdrop")).toBeDefined();
    expect(get("stars")).toBeDefined();
  });

  it("is drawn first, opaque, with no depth test or write, no fog, and is the only 1-triangle fullscreen mesh", () => {
    const b = get("skyBackdrop");
    const m = b.material as ShaderMaterial;
    expect(m.depthTest).toBe(false);
    expect(m.depthWrite).toBe(false);
    expect(m.transparent).toBe(false);
    expect(m.fog).toBe(false);
    expect(b.geometry.getAttribute("position").count).toBe(3);
    let lowest = Infinity;
    handle.scene.traverse((o) => { if (o !== b && o.renderOrder < lowest) lowest = o.renderOrder; });
    expect(b.renderOrder).toBe(BACKDROP_RENDER_ORDER);
    expect(b.renderOrder).toBeLessThan(lowest);
  });

  it("the moon billboard and the stars draw after the backdrop (transparent list, higher order)", () => {
    const board = get("moonBillboard");
    expect((board.material as ShaderMaterial).transparent).toBe(true);
    expect(board.renderOrder).toBeGreaterThan(get("skyBackdrop").renderOrder);
    expect((get("stars").material as ShaderMaterial).transparent).toBe(true);
  });

  it("is static: no time uniform, so Reduce_Motion changes nothing", () => {
    expect(Object.keys((get("skyBackdrop").material as ShaderMaterial).uniforms)).toEqual([]);
  });

  it("is not on the AO, bloom or occluder layers (main pass only)", () => {
    expect(get("skyBackdrop").layers.mask).toBe(1);
  });
});
