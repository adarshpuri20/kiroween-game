// Feature: visual-pipeline-characters, task 2.5: the bake at scene build.
// **Validates: Requirements 5.1, 13.10, 17.2, 17.3, 21.1, 21.2, 21.3, 21.4, 21.7, 21.8, 21.9**
import * as fc from "fast-check";
import { BufferAttribute, BufferGeometry, type Mesh, Scene } from "three";
import { describe, expect, it } from "vitest";
import { bakeEnvironment, bakeLampPost, createBakeField } from "../../../../game/render3d/baked/bake-apply";
import { BAKE } from "../../../../game/render3d/baked/bake-lighting";
import { createMaterials } from "../../../../game/render3d/materials";
import { renderedValue } from "../../../../game/render3d/pipeline/shading-model";
import { buildSceneData, type SceneData } from "../../../../game/render3d/scene-data";
import { buildWorld } from "../../../../game/render3d/scene-world";
import { inEnvironmentBand, relativeLuminance } from "../../../../game/render3d/visibility";
import type { Maze } from "../../../../maze/types";
import { gaslampAvailable, gaslampMaze, gaslampName } from "../../../support/gaslamp";

function syntheticMaze(blocks: number): Maze {
  const corridors = Array.from({ length: blocks }, (_, i) => ({
    id: `c${i}`,
    from: i * 2,
    to: i * 2 + 1,
    length: 100,
    polyline: [[i * 60, 0], [i * 60, 100]] as [number, number][],
  }));
  const junctions = corridors.flatMap((c, i) => [
    { id: i * 2, x: i * 60, y: 0 },
    { id: i * 2 + 1, x: i * 60, y: 100 },
  ]);
  return { seed: 7, junctions, corridors, treats: [], powerUps: [] } as unknown as Maze;
}

const NAMES = ["ground", "sidewalk", "asphalt", "walls", "roofs"] as const;

function build(data: SceneData): { scene: Scene; mesh: (n: string) => Mesh } {
  const scene = new Scene();
  buildWorld(scene, data, createMaterials());
  return { scene, mesh: (n) => scene.getObjectByName(n) as Mesh };
}
function colours(g: BufferGeometry): Float32Array {
  return g.getAttribute("color").array as Float32Array;
}
function meshNames(scene: Scene): string[] {
  const names: string[] = [];
  scene.traverse((o) => {
    if ((o as Mesh).isMesh) names.push(o.name);
  });
  return names;
}

describe("bake at scene build (Gaslamp Stage)", () => {
  const data = gaslampAvailable && gaslampMaze ? buildSceneData(gaslampMaze) : null;

  it(gaslampName("writes a colour attribute on every environment mesh"), () => {
    if (!data) return;
    const { mesh } = build(data);
    for (const n of NAMES) {
      const g = mesh(n).geometry;
      expect(colours(g).length).toBe(g.getAttribute("position").count * 3);
    }
  });

  it(gaslampName("Property 18: building the scene twice gives identical vertex colours"), () => {
    // Feature: visual-pipeline-characters, Property 18: Baked_Lighting is deterministic and runs only at build
    // **Validates: Requirements 21.1, 21.3, 21.4**
    if (!data) return;
    const a = build(data);
    const b = build(data);
    for (const n of NAMES) expect(Array.from(colours(a.mesh(n).geometry))).toEqual(Array.from(colours(b.mesh(n).geometry)));
  });

  it(gaslampName("Property 17 (baked part): every baked vertex renders inside the Environment_Value_Band"), () => {
    // Feature: visual-pipeline-characters, Property 17: Environment stays inside the value band and the saturation limit
    // **Validates: Requirements 17.2, 17.3, 21.7**
    if (!data) return;
    const { mesh } = build(data);
    for (const n of NAMES) {
      const c = colours(mesh(n).geometry);
      for (let i = 0; i < c.length; i += 3) {
        const v = renderedValue([c[i]!, c[i + 1]!, c[i + 2]!], 1);
        expect(inEnvironmentBand(v), `${n} vertex ${i / 3} renders at ${v}`).toBe(true);
      }
    }
  });

  it(gaslampName("Property 19: vertices near a gaslamp are brighter than vertices far from every lamp"), () => {
    // Feature: visual-pipeline-characters, Property 19: Baked lamp light falls with distance and ambient occlusion is bounded
    // **Validates: Requirements 6.7, 21.1, 21.2, 21.8**
    if (!data) return;
    const field = createBakeField(data);
    const { mesh } = build(data);
    // The ground mesh stores unit-plane coordinates, so the world-space distance test covers the streets.
    for (const n of ["asphalt", "sidewalk"] as const) {
      const pos = mesh(n).geometry.getAttribute("position");
      const c = colours(mesh(n).geometry);
      const lum = (i: number): number => relativeLuminance([c[i * 3]!, c[i * 3 + 1]!, c[i * 3 + 2]!]);
      let nearMin = Infinity;
      let farMax = -Infinity;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const z = pos.getZ(i);
        const d = field.distToLamp(x, z);
        if (d <= 2) nearMin = Math.min(nearMin, lum(i));
        else if (d === Infinity && field.distToFootprint(x, z) === Infinity) farMax = Math.max(farMax, lum(i));
      }
      expect(nearMin).toBeLessThan(Infinity);
      expect(farMax).toBeGreaterThan(-Infinity);
      expect(nearMin).toBeGreaterThan(farMax);
    }
  });

  it(gaslampName("Property 20 (mesh count): the bake adds no mesh; extra triangles stay under the cap"), () => {
    // Feature: visual-pipeline-characters, Property 20: The bake adds no mesh and no draw call
    // **Validates: Requirements 13.10, 21.9**
    if (!data) return;
    const { scene } = build(data);
    expect(meshNames(scene).sort()).toEqual(
      ["asphalt", "edgeGlow", "ground", "moon", "moonHalo", "roofs", "sidewalk", "skyDome", "walls"].sort(),
    );
    const { mesh } = build(data);
    const raw = buildSceneData(gaslampMaze!);
    expect(raw.streets.asphalt.indices.length).toBeGreaterThan(0);
    let tris = 0;
    for (const n of ["ground", "sidewalk", "asphalt"]) tris += mesh(n).geometry.getIndex()!.count / 3;
    const before = 2 + raw.streets.sidewalk.indices.length / 3 + raw.streets.asphalt.indices.length / 3;
    expect(tris - before).toBeLessThanOrEqual(BAKE.ENV_EXTRA_TRIANGLES_MAX);
    // eslint-disable-next-line no-console
    console.log(`extra triangles: ${tris - before}`);
  });

  it(gaslampName("bake time on the Gaslamp Stage"), () => {
    if (!data) return;
    build(data); // warm up
    const t0 = performance.now();
    build(data);
    const ms = performance.now() - t0;
    // eslint-disable-next-line no-console
    console.log(`scene-world build with bake: ${ms.toFixed(1)} ms`);
    expect(ms).toBeLessThan(1000);
  });
});

describe("bake edge cases", () => {
  const base = buildSceneData(syntheticMaze(3));

  it("builds with no lamps", () => {
    const { mesh } = build({ ...base, lamps: [] });
    const c = colours(mesh("asphalt").geometry);
    expect(c.length).toBeGreaterThan(0);
    expect(Array.from(c).every(Number.isFinite)).toBe(true);
  });

  it("builds with no buildings", () => {
    const none: SceneData["buildings"] = {
      specs: [],
      walls: { positions: new Float32Array(0), normals: new Float32Array(0), uvs: new Float32Array(0), lit: new Float32Array(0), indices: new Uint32Array(0) },
      roofs: { positions: new Float32Array(0), indices: new Uint32Array(0) },
    };
    const { mesh } = build({ ...base, buildings: none });
    expect(colours(mesh("asphalt").geometry).length).toBeGreaterThan(0);
  });

  it("builds an empty maze without throwing", () => {
    const empty = buildSceneData({ seed: 1, junctions: [], corridors: [], treats: [], powerUps: [] } as unknown as Maze);
    expect(() => build(empty)).not.toThrow();
  });

  it("bakeEnvironment returns geometries and adds nothing else", () => {
    const { mesh } = build(base);
    const r = bakeEnvironment(
      base,
      { ground: mesh("ground").geometry.clone(), sidewalk: mesh("sidewalk").geometry.clone(), asphalt: mesh("asphalt").geometry.clone(), walls: mesh("walls").geometry.clone(), roofs: mesh("roofs").geometry.clone() },
    );
    expect(Object.keys(r).sort()).toEqual(["asphalt", "extraTriangles", "ground", "sidewalk"]);
  });

  it("bakeLampPost darkens the base and leaves the top lighter", () => {
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(Float32Array.from([0, 0, 0, 0, 10, 0]), 3));
    bakeLampPost(g);
    const c = colours(g);
    expect(relativeLuminance([c[3]!, c[4]!, c[5]!])).toBeGreaterThan(relativeLuminance([c[0]!, c[1]!, c[2]!]));
  });

  it("determinism holds across random small mazes", () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 4 }), (blocks) => {
        const d = buildSceneData(syntheticMaze(blocks));
        const a = build(d);
        const b = build(d);
        for (const n of NAMES) expect(Array.from(colours(a.mesh(n).geometry))).toEqual(Array.from(colours(b.mesh(n).geometry)));
      }),
      { numRuns: 20 },
    );
  });
});
