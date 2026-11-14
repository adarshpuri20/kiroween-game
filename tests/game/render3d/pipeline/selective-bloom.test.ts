import { describe, expect, it, vi } from "vitest";
import * as fc from "fast-check";
import {
  Color,
  Fog,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  PerspectiveCamera,
  Scene,
  Vector2,
  BoxGeometry,
  WebGLRenderTarget,
} from "three";
import type { WebGLRenderer } from "three";
import { MaterialSwap } from "../../../../game/render3d/pipeline/material-swap";
import {
  BLOOM_RADIUS,
  BLOOM_STRENGTH,
  SelectiveBloomPass,
  additiveBlendClamped,
} from "../../../../game/render3d/pipeline/selective-bloom";
import { BLOOM, MAIN, OCCLUDER } from "../../../../game/render3d/pipeline/layers";

function makeOccluders(n: number): Mesh[] {
  const geo = new BoxGeometry(1, 1, 1);
  const out: Mesh[] = [];
  for (let i = 0; i < n; i++) out.push(new Mesh(geo, new MeshLambertMaterial({ color: i })));
  return out;
}

function makeStubRenderer(onRender?: () => void) {
  const calls: string[] = [];
  const stub = {
    autoClear: true,
    getRenderTarget: () => null,
    setRenderTarget: vi.fn(),
    getClearColor: (c: Color) => c.set(0x123456),
    getClearAlpha: () => 0.5,
    setClearColor: vi.fn(),
    clear: vi.fn(),
    render: vi.fn(() => {
      calls.push("render");
      onRender?.();
    }),
  };
  return { stub, renderer: stub as unknown as WebGLRenderer };
}

function makeRig(scale: 1 | 0.5 = 1, occluderCount = 3) {
  const scene = new Scene();
  scene.background = new Color(0x112233);
  scene.fog = new Fog(0x000000, 1, 100);
  const camera = new PerspectiveCamera();
  camera.layers.mask = MAIN;
  const uniforms = { uBloomOnly: { value: 0 } };
  const occluders = makeOccluders(occluderCount);
  const swap = new MaterialSwap(occluders, uniforms);
  const pass = new SelectiveBloomPass({ scene, camera, size: new Vector2(64, 32), scale, swap });
  pass.bloom.render = vi.fn();
  return { scene, camera, uniforms, occluders, swap, pass };
}

describe("MaterialSwap", () => {
  it("apply swaps to one shared black material and sets uBloomOnly; restore undoes it", () => {
    const uniforms = { uBloomOnly: { value: 0 } };
    const occluders = makeOccluders(4);
    const originals = occluders.map((m) => m.material);
    const swap = new MaterialSwap(occluders, uniforms);
    swap.apply();
    expect(uniforms.uBloomOnly.value).toBe(1);
    for (const m of occluders) expect(m.material).toBe(swap.blackMaterial);
    expect(swap.blackMaterial.color.getHex()).toBe(0);
    swap.restore();
    expect(uniforms.uBloomOnly.value).toBe(0);
    occluders.forEach((m, i) => expect(m.material).toBe(originals[i]));
  });

  it("a second apply does not overwrite the saved originals", () => {
    const uniforms = { uBloomOnly: { value: 0 } };
    const occluders = makeOccluders(2);
    const originals = occluders.map((m) => m.material);
    const swap = new MaterialSwap(occluders, uniforms);
    swap.apply();
    swap.apply();
    swap.restore();
    occluders.forEach((m, i) => expect(m.material).toBe(originals[i]));
  });
});

describe("SelectiveBloomPass", () => {
  it("uses BLOOM | OCCLUDER and nulls background and fog while rendering, then restores", () => {
    const { scene, camera, uniforms, occluders, pass } = makeRig();
    const originals = occluders.map((m) => m.material);
    const background = scene.background;
    const fog = scene.fog;
    let seen: { mask: number; bg: unknown; fog: unknown; bloomOnly: number; mat: unknown } | null = null;
    const { stub, renderer } = makeStubRenderer(() => {
      if (seen !== null) return; // first call is the bloom scene render; the second is the blend quad
      seen = {
        mask: camera.layers.mask,
        bg: scene.background,
        fog: scene.fog,
        bloomOnly: uniforms.uBloomOnly.value,
        mat: occluders[0]!.material,
      };
    });
    const target = new WebGLRenderTarget(8, 8);
    pass.render(renderer, target, target);
    expect(seen).not.toBeNull();
    expect(seen!.mask).toBe(BLOOM | OCCLUDER);
    expect(seen!.bg).toBeNull();
    expect(seen!.fog).toBeNull();
    expect(seen!.bloomOnly).toBe(1);
    expect(seen!.mat).toBeInstanceOf(MeshBasicMaterial);
    expect(camera.layers.mask).toBe(MAIN);
    expect(scene.background).toBe(background);
    expect(scene.fog).toBe(fog);
    expect(uniforms.uBloomOnly.value).toBe(0);
    occluders.forEach((m, i) => expect(m.material).toBe(originals[i]));
    expect(stub.autoClear).toBe(true);
    expect(pass.needsSwap).toBe(false);
  });

  it("restores everything when the render step throws", () => {
    const { scene, camera, uniforms, occluders, pass } = makeRig();
    const originals = occluders.map((m) => m.material);
    const background = scene.background;
    const { renderer } = makeStubRenderer(() => {
      throw new Error("boom");
    });
    const target = new WebGLRenderTarget(8, 8);
    expect(() => pass.render(renderer, target, target)).toThrow("boom");
    expect(camera.layers.mask).toBe(MAIN);
    expect(scene.background).toBe(background);
    expect(scene.fog).not.toBeNull();
    expect(uniforms.uBloomOnly.value).toBe(0);
    occluders.forEach((m, i) => expect(m.material).toBe(originals[i]));
  });

  it("configures the inner bloom with threshold 0 and the design constants", () => {
    const { pass } = makeRig();
    expect(pass.bloom.threshold).toBe(0);
    expect(pass.bloom.strength).toBe(BLOOM_STRENGTH);
    expect(pass.bloom.radius).toBe(BLOOM_RADIUS);
  });

  it("sizes the bloom target at scale 1 and 0.5", () => {
    const full = makeRig(1).pass;
    expect(full.bloomTarget.width).toBe(64);
    full.setSize(100, 50);
    expect([full.bloomTarget.width, full.bloomTarget.height]).toEqual([100, 50]);
    const half = makeRig(0.5).pass;
    expect(half.bloomTarget.width).toBe(32);
    half.setSize(100, 50);
    expect([half.bloomTarget.width, half.bloomTarget.height]).toEqual([50, 25]);
  });

  it("dispose disposes the target and the inner pass", () => {
    const { pass } = makeRig();
    const t = vi.spyOn(pass.bloomTarget, "dispose");
    const b = vi.spyOn(pass.bloom, "dispose");
    pass.dispose();
    expect(t).toHaveBeenCalledTimes(1);
    expect(b).toHaveBeenCalledTimes(1);
  });
});

describe("additive blend CPU model", () => {
  it("clamps to the disc colour", () => {
    const disc = [0.72, 1.0, 0.24];
    for (const c of disc) {
      expect(additiveBlendClamped(c, c * BLOOM_STRENGTH, c)).toBe(c);
      expect(additiveBlendClamped(c, 0, c)).toBe(c);
    }
    expect(additiveBlendClamped(0.9, 0.9)).toBe(1);
  });
});

describe("Property 10: Bloom restores every material it changed", () => {
  // Feature: visual-pipeline-characters, Property 10: Bloom restores every material it changed
  // **Validates: Requirements 4.3**
  it("holds for any occluder count, scale and throwing render", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 12 }),
        fc.constantFrom<1 | 0.5>(1, 0.5),
        fc.boolean(),
        (count, scale, shouldThrow) => {
          const { scene, camera, uniforms, occluders, pass } = makeRig(scale, count);
          const originals = occluders.map((m) => m.material);
          const background = scene.background;
          const fog = scene.fog;
          const { renderer } = makeStubRenderer(() => {
            if (shouldThrow) throw new Error("x");
          });
          const target = new WebGLRenderTarget(8, 8);
          try {
            pass.render(renderer, target, target);
          } catch {
            /* expected when shouldThrow */
          }
          expect(uniforms.uBloomOnly.value).toBe(0);
          expect(camera.layers.mask).toBe(MAIN);
          expect(scene.background).toBe(background);
          expect(scene.fog).toBe(fog);
          occluders.forEach((m, i) => expect(m.material).toBe(originals[i]));
        },
      ),
      { numRuns: 100 },
    );
  });
});
