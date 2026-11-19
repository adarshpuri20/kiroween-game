// Feature: visual-gothic-tracking, task 2.4: merged Actor silhouette mesh (shadow use).
// **Validates: Requirements 2.4, 6.4, 15.2**
import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { BAND_B } from "../../../game/render3d/city/environment-band";
import { relativeLuminance } from "../../../game/render/palette";
import { GreaterDepth, Matrix4, type ShaderMaterial } from "three";
import {
  ACTOR_COUNT, OUTLINE_TINT_MIN_LUMINANCE, SHADOW_CAMERA_MASK, SHADOW_ONLY, SILHOUETTE_MAX_TRIANGLES,
  outlineTint, silhouetteColour, updateSilhouettes,
} from "../../../game/render3d/actor-silhouettes";
import { AO, BLOOM, MAIN, OCCLUDER } from "../../../game/render3d/pipeline/layers";
import {
  ACTOR_RENDER_ORDER, FRIGHTENED_DISC_COLOUR, MONSTER_DISC_COLOURS, WOLFY_DISC_COLOUR, WOODY_DISC_COLOUR,
} from "../../../game/render3d/readability";
import { buildScene } from "../../../game/render3d/scene";
import { countScene } from "../../../game/render3d/scene-stats";
import { buildSyntheticMaze } from "../../support/synthetic-maze";

/** Hue in degrees of a `#rrggbb` colour. */
function hue(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  const r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const max = Math.max(r, g, b), d = max - Math.min(r, g, b);
  if (d === 0) return 0;
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return (h * 60 + 360) % 360;
}

const maze = buildSyntheticMaze({ cols: 4, rows: 4, spacing: 60, seed: 0 });

describe("actor silhouettes", () => {
  const h = buildScene(maze);
  const s = h.silhouettes;
  const rigs = [h.woody, ...h.monsters];

  it("holds five bodies of at most 1,200 triangles each, and prints the real counts", () => {
    expect(s.bodyTriangles).toHaveLength(ACTOR_COUNT);
    for (const t of s.bodyTriangles) {
      expect(t).toBeGreaterThan(0);
      expect(t).toBeLessThanOrEqual(SILHOUETTE_MAX_TRIANGLES);
    }
    const total = s.bodyTriangles.reduce((a, b) => a + b, 0);
    console.log(`ACTOR SILHOUETTES triangles per actor=${s.bodyTriangles.join(",")} total=${total}`);
    const index = s.mesh.geometry.getIndex()!;
    expect(index.count / 3).toBe(total);
  });

  it("is one MAIN-only through-wall draw (GreaterDepth, no depth write, never bloom) and a shadow caster", () => {
    expect(s.mesh.castShadow).toBe(true);
    expect(s.mesh.layers.mask).toBe(MAIN);
    expect(s.mesh.layers.mask & (BLOOM | AO | OCCLUDER)).toBe(0);
    expect(SHADOW_CAMERA_MASK & MAIN).toBe(MAIN);
    expect(SHADOW_ONLY & MAIN).toBe(0);
    expect(s.mesh.customDepthMaterial).toBeDefined();
    const m = s.mesh.material as ShaderMaterial;
    expect(m.depthFunc).toBe(GreaterDepth);
    expect(m.depthWrite).toBe(false);
    // Changed on purpose in task 15.9: the draw is in the opaque list, before the actors (was transparent, after them).
    expect(m.transparent).toBe(false);
    expect(s.mesh.renderOrder).toBe(ACTOR_RENDER_ORDER - 1);
    // the shadow camera sees the same mesh: no extra call from the shadow mask
    expect(countScene(h.scene, SHADOW_CAMERA_MASK).drawCalls).toBe(countScene(h.scene, MAIN).drawCalls);
  });

  it("silhouetteColour: tint of the signature colour, tint of frightened cyan for frightened monsters only", () => {
    expect(silhouetteColour("woody", "active", "#123456")).toBe(outlineTint(WOODY_DISC_COLOUR));
    expect(silhouetteColour("woody", "frightened", "#123456")).toBe(outlineTint(WOODY_DISC_COLOUR));
    expect(silhouetteColour("wolfy", "active", "#123456")).toBe(outlineTint(WOLFY_DISC_COLOUR));
    expect(silhouetteColour("drac", "active", "#123456")).toBe(outlineTint("#123456"));
    for (const a of ["wolfy", "drac", "mummie", "franky"] as const)
      for (const f of ["frightened", "frightenedFlash"] as const)
        expect(silhouetteColour(a, f, "#123456")).toBe(outlineTint(FRIGHTENED_DISC_COLOUR));
  });

  it("outline tints keep the hue of their source (within 15 degrees) and reach luminance 0.64", () => {
    for (const c of [WOODY_DISC_COLOUR, FRIGHTENED_DISC_COLOUR, WOLFY_DISC_COLOUR, ...MONSTER_DISC_COLOURS]) {
      const t = outlineTint(c);
      expect(relativeLuminance(t), c).toBeGreaterThanOrEqual(OUTLINE_TINT_MIN_LUMINANCE);
      const d = Math.abs(hue(t) - hue(c));
      expect(Math.min(d, 360 - d), c).toBeLessThanOrEqual(15);
    }
  });

  // Feature: visual-gothic-tracking, Property 16: Silhouette colour follows the Actor and the form
  // **Validates: Requirements 6.1, 6.2, 6.7**
  it("Property 16: colour follows the Actor and the form, with 3:1 contrast against the Value band extremes", () => {
    const monsterColours = MONSTER_DISC_COLOURS;
    const forms = ["active", "frightened", "frightenedFlash"] as const;
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 4 }), fc.constantFrom(...forms), (k, form) => {
        const actor = (["woody", "wolfy", "drac", "mummie", "franky"] as const)[k]!;
        const own = k >= 1 ? monsterColours[k - 1]! : WOODY_DISC_COLOUR;
        const got = silhouetteColour(actor, form, own);
        const frightened = form !== "active";
        const expected = outlineTint(k === 0 ? WOODY_DISC_COLOUR : frightened ? FRIGHTENED_DISC_COLOUR : own);
        return got === expected;
      }),
      { numRuns: 100 },
    );
    const darkest = BAND_B.asphalt.min;
    const lightest = Math.max(BAND_B.wall.max, BAND_B.roof.max);
    const lines: string[] = [];
    const ratios: [string, number, number][] = [];
    for (const c of [WOODY_DISC_COLOUR, FRIGHTENED_DISC_COLOUR, WOLFY_DISC_COLOUR, ...monsterColours].map(outlineTint)) {
      const l = relativeLuminance(c);
      const vsDark = (l + 0.05) / (darkest + 0.05);
      const vsLight = (l + 0.05) / (lightest + 0.05);
      lines.push(`${c} L=${l.toFixed(3)} vsDarkest=${vsDark.toFixed(2)} vsLightest=${vsLight.toFixed(2)}`);
      ratios.push([c, vsDark, vsLight]);
    }
    console.log(`SILHOUETTE CONTRAST ${lines.join(" | ")}`);
    for (const [c, vsDark, vsLight] of ratios) {
      expect(vsDark, c).toBeGreaterThanOrEqual(3);
      expect(vsLight, c).toBeGreaterThanOrEqual(3);
    }
  });

  it("the five matrices follow the Actors each frame; a hidden Actor collapses", () => {
    rigs.forEach((r, k) => r.root.position.set(10 * (k + 1), 0, -5 * k));
    h.monsters[2]!.root.visible = false;
    updateSilhouettes(s, rigs);
    rigs.forEach((r, k) => {
      const m = new Matrix4().fromArray(s.matrices, k * 16);
      if (k === 3) {
        expect(m.elements[0]).toBe(0);
        return;
      }
      r.inner.updateWorldMatrix(true, false);
      expect(m.elements).toEqual(r.inner.matrixWorld.elements);
      expect(m.elements[12]).toBeCloseTo(10 * (k + 1), 5);
    });
    h.monsters[2]!.root.visible = true;
  });

  it("geometry is deterministic across builds", () => {
    const b = buildScene(maze).silhouettes;
    const pa = s.mesh.geometry.getAttribute("position").array;
    const pb = b.mesh.geometry.getAttribute("position").array;
    expect(Array.from(pb)).toEqual(Array.from(pa));
    expect(b.bodyTriangles).toEqual(s.bodyTriangles);
  });
});
