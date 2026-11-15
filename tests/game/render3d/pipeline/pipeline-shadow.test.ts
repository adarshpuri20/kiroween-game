// Task 2.3: shadows are wired into the pipeline. Requirements 2.1, 2.7, 2.10, 15.8.
import { DirectionalLight } from "three";
import { describe, expect, it, vi } from "vitest";
import { createPipeline } from "../../../../game/render3d/pipeline/pipeline";
import type { SlabBox } from "../../../../game/render3d/shadow/shadow-config";
import { makeOptions, type StubPass } from "./pipeline-stubs";

const slab: SlabBox = { minX: -300, maxX: 300, minZ: -250, maxZ: 250 };

/** Replaces the stub's shadowMap with one that counts every `needsUpdate = true`. */
function countingShadowMap(renderer: unknown) {
  const counts = { dirty: 0 };
  let flag = false;
  const map = {
    enabled: true,
    autoUpdate: true,
    type: 0,
    get needsUpdate() {
      return flag;
    },
    set needsUpdate(v: boolean) {
      flag = v;
      if (v) counts.dirty++;
    },
  };
  (renderer as { shadowMap: unknown }).shadowMap = map;
  return { counts, map };
}

function withShadow(tier: "high" | "medium" | "low", extra = {}) {
  const light = new DirectionalLight();
  const made = makeOptions(tier, { shadow: { light, slab }, ...extra });
  return { ...made, light };
}

describe("pipeline shadows", () => {
  it.each(["high", "medium"] as const)("%s: needsUpdate is set once per frame", (tier) => {
    const { options, renderer } = withShadow(tier);
    const { counts, map } = countingShadowMap(renderer);
    const p = createPipeline(options);
    expect(map.enabled).toBe(true);
    expect(map.autoUpdate).toBe(false);
    for (let i = 1; i <= 3; i++) {
      p.render();
      expect(counts.dirty).toBe(i);
    }
  });

  it("low never calls markShadowDirty and has shadows off", () => {
    const { options, renderer, light } = withShadow("low");
    const { counts, map } = countingShadowMap(renderer);
    const p = createPipeline(options);
    p.render();
    p.render();
    expect(counts.dirty).toBe(0);
    expect(map.enabled).toBe(false);
    expect(light.castShadow).toBe(false);
  });

  it("without a shadow option shadows stay off", () => {
    const { options, renderer } = makeOptions("high");
    createPipeline(options);
    expect(renderer.shadowMap.enabled).toBe(false);
  });

  it("tier switching changes flags and map size only", () => {
    const light = new DirectionalLight();
    const seen: Array<[boolean, number]> = [];
    for (const tier of ["high", "medium", "low", "high"] as const) {
      const { options, renderer } = makeOptions(tier, { shadow: { light, slab } });
      createPipeline(options);
      seen.push([renderer.shadowMap.enabled, light.shadow.mapSize.x]);
    }
    expect(seen.map((s) => s[0])).toEqual([true, true, false, true]);
    expect(seen[0]![1]).toBe(4096);
    expect(seen[1]![1]).toBe(2048);
    expect(seen[3]![1]).toBe(4096);
  });

  it("falls back to the low handle with one warning when shadow setup throws", () => {
    const warn = vi.fn();
    const { options, renderer } = withShadow("high", { warn });
    let enabled = true;
    Object.defineProperty(renderer.shadowMap, "type", {
      configurable: true,
      get: () => 0,
      set: () => {
        if (enabled) throw new Error("shadow allocation");
      },
    });
    const p = createPipeline(options);
    enabled = false;
    expect(p.tier).toBe("low");
    expect(p.fellBack).toBe(true);
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it("falls back to low with one warning when the first draw fails", () => {
    const warn = vi.fn();
    const onRequestLow = vi.fn();
    const { options, made } = withShadow("medium", { warn, onRequestLow });
    const p = createPipeline(options);
    (made.render as StubPass).throwOnRender = true;
    p.render();
    p.render();
    expect(onRequestLow).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledTimes(1);
  });
});
