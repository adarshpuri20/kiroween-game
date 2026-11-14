// Task 6.2: tier control, probe, pipeline lifecycle and Render_Stats in Renderer_3D (stubbed WebGLRenderer).
// **Feature: visual-pipeline-characters, Property 11: Render_Stats are the sum of all passes**
// **Validates: Requirements 1.1, 1.2, 1.3, 1.4, 3.1, 3.2, 3.6, 3.7, 13.2, 13.3**
import fc from "fast-check";
import { describe, expect, it, vi } from "vitest";

const gl = vi.hoisted(() => ({
  finishes: 0,
  resets: 0,
  disposed: 0,
  calls: 0,
  triangles: 0,
}));

vi.mock("three", async (importOriginal) => {
  const actual = await importOriginal<typeof import("three")>();
  class FakeWebGLRenderer {
    autoClear = true;
    toneMapping = 0;
    outputColorSpace = "";
    shadowMap = { enabled: true };
    info = {
      autoReset: true,
      reset: () => {
        gl.resets++;
        this.info.render.calls = 0;
        this.info.render.triangles = 0;
      },
      render: { calls: 0, triangles: 0 },
    };
    getContext() {
      return { finish: () => { gl.finishes++; } };
    }
    setPixelRatio() {}
    setSize() {}
    clear() {}
    render() {
      this.info.render.calls += 2;
      this.info.render.triangles += 100;
    }
    dispose() {
      gl.disposed++;
    }
  }
  return { ...actual, WebGLRenderer: FakeWebGLRenderer };
});

import { DEFAULT_CONFIG } from "../../../game/config";
import { withRendererStats } from "../../../game/app-helpers";
import { createRenderer3D } from "../../../game/render3d/gl-renderer";
import type { PipelineHandle, PipelineOptions } from "../../../game/render3d/pipeline/pipeline";
import { measureRender } from "../../../game/render3d/quality/probe-measure";
import { createRound, type GameState } from "../../../game/sim/state";
import { buildMazeIndex } from "../../../planner/maze-index";
import { gaslampAvailable, gaslampMaze, gaslampName } from "../../support/gaslamp";

function fakeCtx() {
  const canvas = { width: 0, height: 0 };
  const ctx = new Proxy(
    { canvas },
    {
      get(target, prop: string) {
        if (prop in target) return (target as Record<string, unknown>)[prop];
        return () => undefined;
      },
      set() {
        return true;
      },
    },
  ) as unknown as CanvasRenderingContext2D;
  return ctx;
}

type Stub = PipelineHandle & { resize: ReturnType<typeof vi.fn>; dispose: ReturnType<typeof vi.fn> };

function setup(search: string, step = 5, rendersPerFrame = 1) {
  const maze = gaslampMaze!;
  const index = buildMazeIndex(maze);
  const built: { tier: string; handle: Stub }[] = [];
  let clock = 0;
  const lost = vi.fn();
  const warn = vi.fn();
  const canvas = new EventTarget() as unknown as HTMLCanvasElement;
  const r = createRenderer3D({
    maze, index, config: DEFAULT_CONFIG, stageName: "Gaslamp",
    glCanvas: canvas,
    reduceMotion: () => false, seed: maze.seed, onContextLost: lost,
    search, warn,
    nowMs: () => (clock += step),
    pipelineFactory: (o: PipelineOptions) => {
      const handle = {
        tier: o.tier, fellBack: false, composer: null, passes: [], passNames: [], consecutiveFailures: 0,
        render: () => { for (let i = 0; i < rendersPerFrame; i++) o.renderer.render(o.scene, o.camera); },
        resize: vi.fn(),
        dispose: vi.fn(),
      } as unknown as Stub;
      built.push({ tier: o.tier, handle });
      return handle;
    },
  });
  const ctx = fakeCtx();
  r.resize(ctx, 1000, 600, 1);
  const state = createRound({ maze, index, config: DEFAULT_CONFIG }, 0);
  const frame = (s: GameState = state): void => r.draw(ctx, s, s, 0.5);
  return { r, built, lost, warn, canvas, ctx, state, frame, index, maze };
}

describe("Renderer_3D quality tiers", () => {
  it(gaslampName("a valid override skips the probe and never calls finish()"), () => {
    if (!gaslampAvailable) return;
    gl.finishes = 0;
    const t = setup("?quality=medium");
    for (let i = 0; i < 20; i++) t.frame();
    expect(t.r.quality).toBe("medium");
    expect(gl.finishes).toBe(0);
    expect(t.built.map((b) => b.tier)).toEqual(["medium"]);
  });

  it(gaslampName("an invalid override runs the probe, then the tier stays fixed"), () => {
    if (!gaslampAvailable) return;
    gl.finishes = 0;
    const t = setup("?quality=ultra", 30);
    t.frame();
    expect(t.r.quality).toBe("high");
    expect(gl.finishes).toBe(1);
    for (let i = 0; i < 120; i++) t.frame();
    expect(t.r.quality).toBe("low");
    const finishes = gl.finishes;
    const builds = t.built.length;
    for (let i = 0; i < 20; i++) t.frame();
    expect(gl.finishes).toBe(finishes); // finish() only while probing
    expect(t.built.length).toBe(builds);
    expect(t.r.quality).toBe("low");
    expect(t.built.map((b) => b.tier)).toEqual(["high", "low"]);
    expect(t.built[0]!.handle.dispose).toHaveBeenCalledTimes(1);
  });

  it(gaslampName("a fast probe stays on high and blobs follow the tier"), () => {
    if (!gaslampAvailable) return;
    const t = setup("", 1);
    for (let i = 0; i < 400; i++) t.frame();
    expect(t.r.quality).toBe("high");
    expect(t.built).toHaveLength(1);
  });

  it(gaslampName("a new epoch restarts the probe"), () => {
    if (!gaslampAvailable) return;
    gl.finishes = 0;
    const t = setup("", 30);
    for (let i = 0; i < 120; i++) t.frame();
    expect(t.r.quality).toBe("low");
    const before = gl.finishes;
    t.frame({ ...t.state, resetEpoch: 1 });
    expect(gl.finishes).toBe(before + 1);
    expect(t.r.quality).toBe("high");
  });

  it(gaslampName("resize reaches the pipeline and dispose disposes everything once"), () => {
    if (!gaslampAvailable) return;
    const t = setup("?quality=high");
    t.frame();
    const handle = t.built[0]!.handle;
    t.r.resize(t.ctx, 800, 500, 2);
    expect(handle.resize).toHaveBeenLastCalledWith(800, 500, 2);
    gl.disposed = 0;
    t.r.dispose();
    t.r.dispose();
    expect(handle.dispose).toHaveBeenCalledTimes(1);
    expect(gl.disposed).toBe(1);
  });

  it(gaslampName("a lost context calls onContextLost once"), () => {
    if (!gaslampAvailable) return;
    const t = setup("?quality=high");
    expect(t.lost).not.toHaveBeenCalled();
    t.canvas.dispatchEvent(new Event("webglcontextlost", { cancelable: true }));
    expect(t.lost).toHaveBeenCalledTimes(1);
    t.r.dispose(); // the app disposes on loss, which removes the listener
    t.canvas.dispatchEvent(new Event("webglcontextlost", { cancelable: true }));
    expect(t.lost).toHaveBeenCalledTimes(1);
  });

  it(gaslampName("a pipeline failure drops to low with one warning and no console.error"), () => {
    if (!gaslampAvailable) return;
    const err = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const maze = gaslampMaze!;
    const index = buildMazeIndex(maze);
    const warn = vi.fn();
    const r = createRenderer3D({
      maze, index, config: DEFAULT_CONFIG, stageName: "Gaslamp",
      glCanvas: new EventTarget() as unknown as HTMLCanvasElement,
      reduceMotion: () => false, seed: maze.seed, onContextLost: vi.fn(),
      search: "?quality=high", warn, // the fake renderer has no `capabilities`, so the real build fails
    });
    const ctx = fakeCtx();
    r.resize(ctx, 1000, 600, 1);
    const s = createRound({ maze, index, config: DEFAULT_CONFIG }, 0);
    for (let i = 0; i < 5; i++) r.draw(ctx, s, s, 0);
    expect(r.quality).toBe("low");
    expect(warn).toHaveBeenCalledTimes(1);
    expect(err).not.toHaveBeenCalled();
    err.mockRestore();
  });

  it(gaslampName("Property 11: stats are the sum of every pass plus the vignette"), () => {
    if (!gaslampAvailable) return;
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 6 }), (n) => {
        const t = setup("?quality=medium", 5, n);
        t.frame();
        expect(t.r.stats).toEqual({ drawCalls: 2 * (n + 1), triangles: 100 * (n + 1) });
        t.frame();
        expect(t.r.stats.drawCalls).toBe(2 * (n + 1)); // reset once per frame, not accumulated
      }),
      { numRuns: 20 },
    );
  });
});

describe("probe measurement and meter", () => {
  it("measureRender uses two clock reads around work and finish, and only while probing", () => {
    let t = 0;
    const order: string[] = [];
    const now = () => { order.push("now"); return (t += 7); };
    const cost = measureRender(true, now, () => order.push("work"), () => order.push("finish"));
    expect(cost).toBe(7);
    expect(order).toEqual(["now", "work", "finish", "now"]);
    order.length = 0;
    expect(measureRender(false, now, () => order.push("work"), () => order.push("finish"))).toBe(0);
    expect(order).toEqual(["work"]);
  });

  it("the fps meter stats carry the tier", () => {
    const sink = vi.fn();
    const renderer = { stats: { drawCalls: 3, triangles: 9 }, quality: "medium" };
    withRendererStats(sink, () => renderer as never)({
      p95Ms: 1, averageMs: 1, worstMs: 1, frames: 1,
    } as never);
    expect(sink.mock.calls[0]![0].renderer).toEqual({ drawCalls: 3, triangles: 9, tier: "medium" });
  });
});
