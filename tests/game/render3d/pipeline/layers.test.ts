import { describe, expect, it } from "vitest";
import { Group, Mesh, PerspectiveCamera } from "three";
import {
  AO,
  ALL_LAYER_BITS,
  BLOOM,
  MAIN,
  OCCLUDER,
  PROXY,
  auditLayers,
  hasAll,
  hasNone,
  setLayers,
} from "../../../../game/render3d/pipeline/layers";
import { layeredPass } from "../../../../game/render3d/pipeline/layered-pass";

describe("layer bits", () => {
  it("match the design table", () => {
    expect([MAIN, AO, BLOOM, OCCLUDER, PROXY]).toEqual([1, 2, 4, 8, 16]);
    expect(ALL_LAYER_BITS).toBe(31);
  });
});

describe("setLayers", () => {
  it("sets the mask on nested groups and meshes", () => {
    const root = new Group();
    const child = new Group();
    const leaf = new Mesh();
    child.add(leaf);
    root.add(child);
    setLayers(root, AO | BLOOM);
    for (const o of [root, child, leaf]) {
      expect(o.layers.mask).toBe(AO | BLOOM);
      expect(o.layers.isEnabled(1)).toBe(true);
      expect(o.layers.isEnabled(0)).toBe(false);
    }
  });
});

describe("auditLayers", () => {
  it("reports objects that break a rule", () => {
    const root = new Group();
    const proxy = new Mesh();
    root.add(proxy);
    setLayers(root, MAIN);
    setLayers(proxy, AO | BLOOM | PROXY);
    const bad = auditLayers(root, (m) => hasNone(m, PROXY) || hasNone(m, MAIN));
    expect(bad).toEqual([]);
    const bad2 = auditLayers(root, (m) => hasAll(m, MAIN));
    expect(bad2).toEqual([proxy]);
  });
});

describe("layeredPass", () => {
  it("sets the mask during the pass and restores it", () => {
    const camera = new PerspectiveCamera();
    camera.layers.mask = MAIN;
    let seen = -1;
    let args: unknown[] = [];
    const pass = {
      render(...a: unknown[]) {
        seen = camera.layers.mask;
        args = a;
      },
    };
    expect(layeredPass(pass, camera, AO)).toBe(pass);
    pass.render(1, 2);
    expect(seen).toBe(AO);
    expect(args).toEqual([1, 2]);
    expect(camera.layers.mask).toBe(MAIN);
  });

  it("restores the mask when the pass throws", () => {
    const camera = new PerspectiveCamera();
    camera.layers.mask = MAIN | BLOOM;
    const pass = {
      render() {
        throw new Error("boom");
      },
    };
    layeredPass(pass, camera, OCCLUDER);
    expect(() => pass.render()).toThrow("boom");
    expect(camera.layers.mask).toBe(MAIN | BLOOM);
  });
});
