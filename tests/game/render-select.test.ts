// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";
import type { Renderer, RendererOptions } from "../../game/render/renderer";
import {
  type Render3dModuleLike,
  type SelectorDeps,
  chooseRenderer,
  createRendererFactory,
  detectWebgl,
} from "../../game/render-select";

const options = {} as RendererOptions;
const fake2d = { tag: "2d" } as unknown as Renderer;
const fake3d = { tag: "3d" } as unknown as Renderer;

function deps(over: Partial<SelectorDeps> = {}): SelectorDeps & { load3d: ReturnType<typeof vi.fn> } {
  const load3d = vi.fn(async (): Promise<Render3dModuleLike> => ({ createRenderer3D: () => fake3d }));
  return {
    search: "",
    webglAvailable: true,
    load3d,
    make2d: vi.fn(() => fake2d),
    mountGlCanvas: vi.fn(() => document.createElement("canvas")),
    unmountGlCanvas: vi.fn(),
    reduceMotion: () => false,
    onContextLost: vi.fn(),
    ...over,
  } as SelectorDeps & { load3d: ReturnType<typeof vi.fn> };
}

describe("detectWebgl", () => {
  it("is true when a context is available", () => {
    expect(detectWebgl(() => ({ getContext: () => ({}) }))).toBe(true);
  });
  it("is false when getContext returns null", () => {
    expect(detectWebgl(() => ({ getContext: () => null }))).toBe(false);
  });
  it("is false when getContext throws", () => {
    expect(
      detectWebgl(() => ({
        getContext: () => {
          throw new Error("no gl");
        },
      })),
    ).toBe(false);
  });
  it("works with a happy-dom canvas whose getContext is stubbed", () => {
    const canvas = document.createElement("canvas");
    vi.spyOn(canvas, "getContext").mockReturnValue(null);
    expect(detectWebgl(() => canvas)).toBe(false);
  });
});

describe("createRendererFactory", () => {
  it("uses 3D when WebGL is available", async () => {
    const d = deps();
    expect(chooseRenderer(true, "")).toBe("3d");
    await expect(createRendererFactory(d)(options, 7)).resolves.toBe(fake3d);
    expect(d.load3d).toHaveBeenCalledTimes(1);
  });

  it("returns 2D synchronously and never loads 3D when WebGL is unavailable", () => {
    const d = deps({ webglAvailable: false });
    expect(createRendererFactory(d)(options, 7)).toBe(fake2d);
    expect(d.load3d).not.toHaveBeenCalled();
  });

  it("returns 2D synchronously and never loads 3D for ?renderer=2d", () => {
    const d = deps({ search: "?renderer=2d" });
    expect(createRendererFactory(d)(options, 7)).toBe(fake2d);
    expect(d.load3d).not.toHaveBeenCalled();
  });

  it("falls back to 2D when the import rejects, with no GL canvas left", async () => {
    const d = deps({ load3d: vi.fn(async () => Promise.reject(new Error("chunk"))) });
    await expect(createRendererFactory(d)(options, 7)).resolves.toBe(fake2d);
    expect(d.mountGlCanvas).not.toHaveBeenCalled();
  });

  it("falls back to 2D and unmounts the GL canvas when createRenderer3D throws", async () => {
    const d = deps({
      load3d: vi.fn(async () => ({
        createRenderer3D: () => {
          throw new Error("gl");
        },
      })),
    });
    await expect(createRendererFactory(d)(options, 7)).resolves.toBe(fake2d);
    expect(d.unmountGlCanvas).toHaveBeenCalledTimes(1);
    expect(document.body.textContent ?? "").not.toMatch(/error/i);
  });

  it("passes seed, canvas, reduceMotion and onContextLost to the 3D renderer", async () => {
    const create = vi.fn(() => fake3d);
    const d = deps({ load3d: vi.fn(async () => ({ createRenderer3D: create })) });
    await createRendererFactory(d)(options, 42);
    const arg = (create.mock.calls[0] as unknown[])[0] as Record<string, unknown>;
    expect(arg.seed).toBe(42);
    expect(arg.glCanvas).toBeInstanceOf(HTMLCanvasElement);
    expect(arg.reduceMotion).toBe(d.reduceMotion);
    expect(arg.onContextLost).toBe(d.onContextLost);
  });
});
