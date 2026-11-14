import { afterEach, describe, expect, it, vi } from "vitest";
import { DirectionalLight, HalfFloatType, HemisphereLight } from "three";
import {
  GTAO_BLEND_INTENSITY,
  GTAO_MAX_RADIUS,
  GTAO_RADIUS,
  createPipeline,
} from "../../../../game/render3d/pipeline/pipeline";
import { passList } from "../../../../game/render3d/quality/pass-list";
import { makeOptions } from "./pipeline-stubs";
import type { StubPass } from "./pipeline-stubs";

afterEach(() => vi.restoreAllMocks());

describe("createPipeline", () => {
  it.each(["high", "medium"] as const)("builds the %s pass order from passList", (tier) => {
    const { options } = makeOptions(tier);
    const p = createPipeline(options);
    expect(p.tier).toBe(tier);
    expect(p.passNames).toEqual(passList(tier));
    expect(p.composer?.passes).toHaveLength(passList(tier).length);
    expect(p.passes.map((x) => (x as unknown as { label: string }).label)).toEqual(
      passList(tier).map((n) => (n === "render" ? "render" : n)),
    );
  });

  it("low renders directly with no composer", () => {
    const { options, state } = makeOptions("low");
    const p = createPipeline(options);
    expect(p.composer).toBeNull();
    expect(p.passes).toHaveLength(0);
    p.render();
    expect(state.directRenders).toBe(1);
  });

  it("disposes every pass and both composer targets exactly once", () => {
    const { options, made } = makeOptions("high");
    const p = createPipeline(options);
    const rt1 = vi.spyOn(p.composer!.renderTarget1, "dispose");
    const rt2 = vi.spyOn(p.composer!.renderTarget2, "dispose");
    p.dispose();
    p.dispose();
    for (const pass of Object.values(made)) expect(pass.disposed).toBe(1);
    expect(rt1).toHaveBeenCalledTimes(1);
    expect(rt2).toHaveBeenCalledTimes(1);
  });

  it.each(["high", "medium"] as const)("uses half-float targets with 4-sample MSAA in %s", (tier) => {
    const { options } = makeOptions(tier);
    const p = createPipeline(options);
    expect(p.composer!.renderTarget1.samples).toBe(4);
    expect(p.composer!.renderTarget2.samples).toBe(4);
    expect(p.composer!.renderTarget1.texture.type).toBe(HalfFloatType);
  });

  it("falls back to low with one warning when construction throws", () => {
    const warn = vi.fn();
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const { options, made } = makeOptions("high", { warn });
    options.factories = {
      ...options.factories,
      bloom: () => {
        throw new Error("shader");
      },
    };
    const p = createPipeline(options);
    expect(p.tier).toBe("low");
    expect(p.fellBack).toBe(true);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(error).not.toHaveBeenCalled();
    expect(made.render?.disposed).toBe(1);
    expect(made.gtao?.disposed).toBe(1);
  });

  it("falls back to low with one warning on a non-WebGL2 renderer", () => {
    const warn = vi.fn();
    const { options } = makeOptions("medium", { warn }, false);
    const p = createPipeline(options);
    expect(p.tier).toBe("low");
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it("requests low after 3 consecutive failed frames, once, and resets on success", () => {
    const onRequestLow = vi.fn();
    const { options, made } = makeOptions("high", { onRequestLow });
    const p = createPipeline(options);
    const smaa = made.output as StubPass;
    smaa.throwOnRender = true;
    p.render();
    p.render();
    expect(p.consecutiveFailures).toBe(2);
    smaa.throwOnRender = false;
    p.render();
    expect(p.consecutiveFailures).toBe(0);
    smaa.throwOnRender = true;
    p.render();
    p.render();
    expect(onRequestLow).not.toHaveBeenCalled();
    p.render();
    p.render();
    expect(onRequestLow).toHaveBeenCalledTimes(1);
  });

  it("keeps GTAO radius within 4 m and disables shadow maps", () => {
    expect(GTAO_RADIUS).toBeLessThanOrEqual(GTAO_MAX_RADIUS);
    expect(GTAO_BLEND_INTENSITY).toBe(0.85);
    for (const tier of ["high", "medium", "low"] as const) {
      const { options, renderer } = makeOptions(tier);
      createPipeline(options);
      expect(renderer.shadowMap.enabled).toBe(false);
    }
  });

  it("no scene light casts shadows", async () => {
    const mod = await import("../../../../game/render3d/lighting");
    const lights = Object.values(mod).flatMap((v) => (v instanceof DirectionalLight || v instanceof HemisphereLight ? [v] : []));
    for (const l of lights) expect(l.castShadow).toBe(false);
  });
});
