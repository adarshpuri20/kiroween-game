// Task 7.2: a scripted round at each tier logs no console error; console.warn only on the fallback path.
// **Validates: Requirements 14.5**
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("three", async (importOriginal) => {
  const actual = await importOriginal<typeof import("three")>();
  class FakeWebGLRenderer {
    autoClear = true;
    toneMapping = 0;
    outputColorSpace = "";
    shadowMap = { enabled: true };
    info = {
      autoReset: true,
      reset: () => { this.info.render.calls = 0; this.info.render.triangles = 0; },
      render: { calls: 0, triangles: 0 },
    };
    getContext() { return { finish: () => undefined }; }
    setPixelRatio() {}
    setSize() {}
    clear() {}
    render() { this.info.render.calls += 2; this.info.render.triangles += 100; }
    dispose() {}
  }
  return { ...actual, WebGLRenderer: FakeWebGLRenderer };
});

import { DEFAULT_CONFIG } from "../../../game/config";
import { createRenderer3D } from "../../../game/render3d/gl-renderer";
import type { PipelineHandle, PipelineOptions } from "../../../game/render3d/pipeline/pipeline";
import { createRound } from "../../../game/sim/state";
import { buildMazeIndex } from "../../../planner/maze-index";
import { gaslampAvailable, gaslampMaze, gaslampName } from "../../support/gaslamp";
import { roundStates, scriptedRound } from "../../support/render-round";

function fakeCtx(): CanvasRenderingContext2D {
  return new Proxy({ canvas: { width: 0, height: 0 } }, {
    get: (t, p: string) => (p in t ? (t as Record<string, unknown>)[p] : () => undefined),
    set: () => true,
  }) as unknown as CanvasRenderingContext2D;
}

function spies() {
  return {
    error: vi.spyOn(console, "error").mockImplementation(() => undefined),
    warn: vi.spyOn(console, "warn").mockImplementation(() => undefined),
  };
}

function play(search: string, stubPipeline: boolean) {
  const maze = gaslampMaze!;
  const index = buildMazeIndex(maze);
  const warn = vi.fn();
  let clock = 0;
  const r = createRenderer3D({
    maze, index, config: DEFAULT_CONFIG, stageName: "Gaslamp",
    glCanvas: new EventTarget() as unknown as HTMLCanvasElement,
    reduceMotion: () => false, seed: maze.seed, onContextLost: vi.fn(), search, warn,
    nowMs: () => (clock += 5),
    ...(stubPipeline ? {
      pipelineFactory: (o: PipelineOptions) => ({
        tier: o.tier, fellBack: false, composer: null, passes: [], passNames: [], consecutiveFailures: 0,
        render: () => o.renderer.render(o.scene, o.camera), resize: () => undefined, dispose: () => undefined,
      }) as unknown as PipelineHandle,
    } : {}),
  });
  const ctx = fakeCtx();
  r.resize(ctx, 1536, 864, 1);
  const start = createRound({ maze, index, config: DEFAULT_CONFIG }, 0);
  r.draw(ctx, start, start, 0);
  scriptedRound().forEach((p, i) => {
    const { prev, state } = roundStates(maze, p);
    if (i === 20) r.resize(ctx, 1920, 1080, 2);
    r.draw(ctx, prev, state, (i % 10) / 10);
  });
  r.dispose();
  return { r, warn };
}

afterEach(() => vi.restoreAllMocks());

describe("no console errors in a full round", () => {
  for (const tier of ["high", "medium", "low"] as const) {
    it(gaslampName(`${tier}: no console.error and no console.warn`), () => {
      if (!gaslampAvailable) return;
      const c = spies();
      const { r, warn } = play(`?quality=${tier}`, true);
      expect(r.quality).toBe(tier);
      expect(c.error).not.toHaveBeenCalled();
      expect(c.warn).not.toHaveBeenCalled();
      expect(warn).not.toHaveBeenCalled();
    });
  }

  it(gaslampName("fallback path: one injected warning, never console.error"), () => {
    if (!gaslampAvailable) return;
    const c = spies();
    const { r, warn } = play("?quality=high", false); // the fake renderer cannot build the real pipeline
    expect(r.quality).toBe("low");
    expect(warn).toHaveBeenCalledTimes(1);
    expect(c.error).not.toHaveBeenCalled();
    expect(c.warn).not.toHaveBeenCalled();
  });
});
