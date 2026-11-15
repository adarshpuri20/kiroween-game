// Renderer selector: picks Renderer_3D when WebGL works, Renderer_2D otherwise.
// No static or dynamic import of render3d/ here; the lazy chunk arrives through `load3d`.
import type { BuildingsFile } from "../maze/buildings-file";
import type { Renderer, RendererOptions } from "./render/renderer";

export type RendererChoice = "3d" | "2d";

/** True when the query string holds `renderer=2d`. Takes `location.search` as text. */
export function wantsForced2D(search: string): boolean {
  const query = search.startsWith("?") ? search.slice(1) : search;
  return query.split("&").some((pair) => pair === "renderer=2d");
}

/** "3d" iff WebGL is available and 2D is not forced. */
export function chooseRenderer(webglAvailable: boolean, search: string): RendererChoice {
  return webglAvailable && !wantsForced2D(search) ? "3d" : "2d";
}

/** True when a WebGL context can be created. Any throw or null counts as unavailable. */
export function detectWebgl(createCanvas: () => { getContext(id: string): unknown }): boolean {
  try {
    const canvas = createCanvas();
    return Boolean(canvas.getContext("webgl2") ?? canvas.getContext("webgl"));
  } catch {
    return false;
  }
}

/** `city` is the Stage's loaded Buildings_File; only the 3D renderer reads it. */
export type RendererFactory = (
  options: RendererOptions, mazeSeed: number, city?: BuildingsFile | null,
) => Renderer | Promise<Renderer>;

/** Structural view of the lazy chunk's options and module, so this file never names render3d/. */
export type Render3dOptionsLike = RendererOptions & {
  glCanvas: HTMLCanvasElement;
  reduceMotion: () => boolean;
  seed: number;
  city?: BuildingsFile | null;
  onContextLost: () => void;
  search?: string;
  nowMs?: () => number;
  warn?: (message: string, error: unknown) => void;
};
export type Render3dModuleLike = { createRenderer3D(options: Render3dOptionsLike): Renderer };

export type SelectorDeps = {
  search: string;
  webglAvailable: boolean;
  load3d: () => Promise<Render3dModuleLike>;
  make2d: (o: RendererOptions) => Renderer;
  mountGlCanvas: () => HTMLCanvasElement;
  unmountGlCanvas: () => void;
  reduceMotion: () => boolean;
  onContextLost: () => void;
  /** Clock for the Tier_Probe, supplied from main.ts. */
  nowMs?: () => number;
  /** Receives the pipeline fallback warning; main.ts passes `console.warn`. */
  warn?: (message: string, error: unknown) => void;
};

export function createRendererFactory(deps: SelectorDeps): RendererFactory {
  return (options, mazeSeed, city) => {
    if (chooseRenderer(deps.webglAvailable, deps.search) === "2d") return deps.make2d(options);
    return create3d(deps, options, mazeSeed, city ?? null);
  };
}

async function create3d(
  deps: SelectorDeps, options: RendererOptions, seed: number, city: BuildingsFile | null,
): Promise<Renderer> {
  let mounted = false;
  try {
    const mod = await deps.load3d();
    const glCanvas = deps.mountGlCanvas();
    mounted = true;
    return mod.createRenderer3D({
      ...options,
      glCanvas,
      reduceMotion: deps.reduceMotion,
      seed,
      city,
      onContextLost: deps.onContextLost,
      search: deps.search,
      nowMs: deps.nowMs,
      warn: deps.warn,
    });
  } catch {
    if (mounted) deps.unmountGlCanvas();
    return deps.make2d(options);
  }
}
