// Feature: visual-pipeline-characters, task 6.1: world materials, wall shader, baked colours, layers, lights.
// **Validates: Requirements 1.4, 4.1, 4.2, 4.6, 6.1, 6.6, 8.6, 9.10, 11.8, 12.7, 15.1, 15.2, 15.3, 20.6, 20.7, 21.5, 21.9**
import { describe, expect, it } from "vitest";
import { Color } from "three";
import type { Material, Mesh, Object3D, Texture } from "three";
import { palette } from "../../../game/render/palette";
import { buildPumpkinBodyGeometry } from "../../../game/render3d/pumpkin-geometry";
import { createMaterials, TREAT_BLOOM_INTENSITY } from "../../../game/render3d/materials";
import { AO, BLOOM, MAIN, OCCLUDER } from "../../../game/render3d/pipeline/layers";
import { MaterialSwap } from "../../../game/render3d/pipeline/material-swap";
import {
  ASPHALT_RENDERED_MAX_LUM, hexToLinear, lambertRadiance, renderedLuminance,
} from "../../../game/render3d/pipeline/shading-model";
import { buildScene } from "../../../game/render3d/scene";
import { countLights } from "../../../game/render3d/scene-stats";
import { CITY_WALL_FRAGMENT_SHADER as WALL_FRAGMENT_SHADER, CITY_WALL_VERTEX_SHADER as WALL_VERTEX_SHADER } from "../../../game/render3d/window-texture";
import type { Vec3 } from "../../../game/render3d/visibility";
import { buildSyntheticMaze } from "../../support/synthetic-maze";
import { syntheticCity } from "../../support/synthetic-city";

const maze = buildSyntheticMaze({ cols: 4, rows: 4, spacing: 60, seed: 0 });
const h = buildScene(maze, syntheticCity(maze));
const named = (n: string): Mesh => h.scene.getObjectByName(n) as Mesh;

describe("layers", () => {
  it("every Bloom_Set object is on BLOOM", () => {
    for (const n of ["lampGlow", "powerUpFace", "treatProxy"]) {
      expect(named(n).layers.mask & BLOOM, n).toBe(BLOOM);
    }
  });

  it("no Actor_Disc or Lamp_Pool mesh carries the BLOOM layer (decision C2)", () => {
    expect(named("groundDiscs").layers.mask).toBe(MAIN); // the lamp pools are instances of this mesh
    const offenders: string[] = [];
    h.scene.traverse((o) => {
      if (/^(groundDiscs|lampPools)$/.test(o.name) && (o.layers.mask & BLOOM) !== 0) offenders.push(o.name);
    });
    expect(offenders).toEqual([]);
  });

  it("treats glow at a faint fraction of the bone colour in the bloom render", () => {
    const m = createMaterials();
    const bone = new Color(palette.bone);
    expect(m.treatProxy.color.r).toBeCloseTo(bone.r * TREAT_BLOOM_INTENSITY, 6);
    expect(m.treatProxy.color.g).toBeCloseTo(bone.g * TREAT_BLOOM_INTENSITY, 6);
    expect(m.treatProxy.color.b).toBeCloseTo(bone.b * TREAT_BLOOM_INTENSITY, 6);
    // Stage 5 gate: 0.25 hazed every street (475 proxies, asphalt 0.058 vs 0.021 with them out of bloom).
    expect(TREAT_BLOOM_INTENSITY).toBe(0.03);
  });

  it("proxies are not on MAIN", () => {
    expect(named("treatProxy").layers.mask & MAIN).toBe(0);
    expect(named("treatAoProxy").layers.mask & MAIN).toBe(0);
    expect(named("treatAoProxy").layers.mask & BLOOM).toBe(0);
  });

  it("the city exists and the draw-call table's layers hold", () => {
    expect(h.data.city, "synthetic city survived clipping").not.toBeNull();
    const mask = (n: string): number => named(n).layers.mask;
    expect(mask("deck")).toBe(MAIN | AO);
    expect(mask("asphalt")).toBe(MAIN | AO);
    expect(mask("sidewalk")).toBe(MAIN | AO);
    expect(mask("streetDetail")).toBe(MAIN);
    expect(mask("walls")).toBe(MAIN);
    expect(mask("wallsLow")).toBe(AO | OCCLUDER);
    expect(mask("roofs")).toBe(MAIN);
    expect(mask("roofsLow")).toBe(OCCLUDER);
    expect(mask("trees")).toBe(MAIN);
    expect(mask("mist")).toBe(MAIN);
    expect(named("lampPosts").layers.mask & AO).toBe(AO);
  });

  it("only wallsLow (windows) and roofsLow reach the bloom render; roofsLow is the only swapped occluder", () => {
    expect(h.occluders).toEqual([named("roofsLow")]);
    for (const n of ["walls", "roofs", "deck", "asphalt", "sidewalk", "streetDetail", "trees", "mist"]) {
      expect(named(n).layers.mask & (BLOOM | OCCLUDER), n).toBe(0);
    }
    const swap = new MaterialSwap(h.occluders, h.bloomUniforms);
    swap.apply();
    expect(h.bloomUniforms.uBloomOnly.value).toBe(1);
    swap.restore();
    expect(h.bloomUniforms.uBloomOnly.value).toBe(0);
    expect(named("roofsLow").material).toBe(h.materials.roof);
  });

  it("sky objects are not on AO", () => {
    const bad: Object3D[] = [];
    h.scene.getObjectByName("sky")!.traverse((o) => { if (o.layers.mask & AO) bad.push(o); });
    expect(bad).toEqual([]);
  });
});

describe("wall shader and environment materials", () => {
  it("contains both colour pipeline includes, uBloomOnly and the colour attribute", () => {
    expect(WALL_FRAGMENT_SHADER).toContain("#include <tonemapping_fragment>");
    expect(WALL_FRAGMENT_SHADER).toContain("#include <colorspace_fragment>");
    expect(WALL_FRAGMENT_SHADER).toContain("uniform float uBloomOnly;");
    expect(WALL_VERTEX_SHADER).toContain("attribute vec3 color;");
    expect(h.materials.wall.uniforms.uBloomOnly!.value).toBe(0);
  });

  it("ground, sidewalk, asphalt, roof and lamp post use baked vertex colours with a white material colour", () => {
    const m = createMaterials();
    for (const mat of [m.deck, m.sidewalk, m.asphalt, m.roof, m.lampPost]) {
      expect(mat.vertexColors).toBe(true);
      expect(mat.color.getHexString()).toBe("ffffff");
    }
  });

  it("every environment geometry carries a colour attribute with 3 components", () => {
    for (const n of ["deck", "sidewalk", "asphalt", "walls", "roofs"]) {
      expect(named(n).geometry.getAttribute("color")?.itemSize, n).toBe(3);
    }
    expect(named("lampPosts").geometry.getAttribute("color")?.itemSize).toBe(3);
  });
});

describe("lights", () => {
  it("the scene has exactly 2 lights and only the moon key light casts a shadow", () => {
    expect(countLights(h.scene)).toBe(2);
    h.scene.traverse((o) => {
      if ((o as { isLight?: boolean }).isLight) expect((o as { castShadow: boolean }).castShadow, o.name).toBe(o.name === "moonlight");
    });
  });
});

describe("pools and blobs", () => {
  it("the scene holds the lamp pools and nine contact blobs", () => {
    expect(h.scene.getObjectByName("lampPools")).toBeUndefined();
    expect(h.discs.lamps).toBe(h.data.lamps.length);
    expect(h.discs.base).toBe(h.data.lamps.length + h.data.portalEnds.length);
    expect(h.scene.getObjectByName("contactBlobs")).toBe(h.blobs.mesh);
    expect(h.blobs.mesh.count).toBe(9);
  });
});

describe("treat and pumpkin contrast against the rendered asphalt (3:1)", () => {
  const ratio = (lum: number): number => (lum + 0.05) / (ASPHALT_RENDERED_MAX_LUM + 0.05);
  const lit = (albedo: Vec3, emissive: Vec3): number => {
    const l = lambertRadiance(albedo);
    return renderedLuminance([l[0] + emissive[0], l[1] + emissive[1], l[2] + emissive[2]]);
  };

  it("bone treat", () => {
    expect(ratio(lit(hexToLinear(palette.bone), hexToLinear("#6b6250")))).toBeGreaterThanOrEqual(3);
  });

  it("pumpkin body (area-weighted vertex colour mean)", () => {
    const g = buildPumpkinBodyGeometry();
    const col = g.getAttribute("color");
    const pos = g.getAttribute("position");
    const idx = g.getIndex()!;
    let area = 0;
    const c = [0, 0, 0];
    for (let i = 0; i < idx.count; i += 3) {
      const [a, b, d] = [idx.getX(i), idx.getX(i + 1), idx.getX(i + 2)] as const;
      const u = [pos.getX(b) - pos.getX(a), pos.getY(b) - pos.getY(a), pos.getZ(b) - pos.getZ(a)] as const;
      const v = [pos.getX(d) - pos.getX(a), pos.getY(d) - pos.getY(a), pos.getZ(d) - pos.getZ(a)] as const;
      const ar = 0.5 * Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]);
      for (const k of [a, b, d]) for (let j = 0; j < 3; j++) c[j]! += (ar / 3) * col.getComponent(k, j);
      area += ar;
    }
    const mean: Vec3 = [c[0]! / area, c[1]! / area, c[2]! / area];
    expect(ratio(lit(mean, hexToLinear("#a04e10")))).toBeGreaterThanOrEqual(3);
  });
});

describe("Feature: visual-pipeline-characters, Property 24: no image textures (generated in code)", () => {
  it("every texture on every material in the scene is a code-generated DataTexture or canvas without a source URL", () => {
    const seen = new Set<Texture>();
    const visit = (value: unknown): void => {
      const t = value as Texture | undefined;
      if (t && (t as { isTexture?: boolean }).isTexture) seen.add(t);
    };
    h.scene.traverse((o) => {
      const mat = (o as Mesh).material as Material | Material[] | undefined;
      for (const m of Array.isArray(mat) ? mat : mat ? [mat] : []) {
        for (const v of Object.values(m)) visit(v);
        const u = (m as { uniforms?: Record<string, { value: unknown }> }).uniforms;
        if (u) for (const k of Object.keys(u)) visit(u[k]!.value);
      }
    });
    for (const t of seen) {
      const image = t.image as { src?: unknown; data?: unknown } | null;
      expect(image === null || image.src === undefined, "image has no src").toBe(true);
      expect((t as { isDataTexture?: boolean }).isDataTexture || (t as { isCanvasTexture?: boolean }).isCanvasTexture).toBe(true);
    }
  });
});
