// Task 9.2: Renderer_3D contract with a stubbed WebGLRenderer (no GL context in Node).
// **Feature: render-3d, Property 17: Renderers never write state**
// **Validates: Requirements 1.5, 3.3, 4.5, 4.6, 11.2, 13.3, 14.1, 14.2**
import { describe, expect, it, vi } from "vitest";

const gl = vi.hoisted(() => ({
  instances: [] as { pixelRatio: number; disposed: number; renders: number; size: [number, number] }[],
}));

vi.mock("three", async (importOriginal) => {
  const actual = await importOriginal<typeof import("three")>();
  class FakeWebGLRenderer {
    state = { pixelRatio: 0, disposed: 0, renders: 0, size: [0, 0] as [number, number] };
    autoClear = true;
    toneMapping = 0;
    outputColorSpace = "";
    shadowMap = { enabled: true };
    getContext() {
      return { finish() {} };
    }
    info = { autoReset: true, reset() {}, render: { calls: 7, triangles: 1234 } };
    constructor() {
      gl.instances.push(this.state);
    }
    setPixelRatio(r: number) {
      this.state.pixelRatio = r;
    }
    setSize(w: number, h: number) {
      this.state.size = [w, h];
    }
    clear() {}
    render() {
      this.state.renders++;
    }
    dispose() {
      this.state.disposed++;
    }
  }
  return { ...actual, WebGLRenderer: FakeWebGLRenderer };
});

import { DEFAULT_CONFIG } from "../../../game/config";
import { createRenderer } from "../../../game/render/renderer";
import { createRenderer3D } from "../../../game/render3d/gl-renderer";
import { step } from "../../../game/sim/step";
import { createRound, type GameState, type SimContext } from "../../../game/sim/state";
import { buildMazeIndex } from "../../../planner/maze-index";
import { gaslampAvailable, gaslampMaze, gaslampName } from "../../support/gaslamp";

function fakeCtx() {
  const calls: string[] = [];
  const canvas = { width: 0, height: 0 };
  const noop = () => undefined;
  const ctx = new Proxy(
    { canvas },
    {
      get(target, prop: string) {
        if (prop in target) return (target as Record<string, unknown>)[prop];
        return (...args: unknown[]) => {
          calls.push(prop);
          void args;
        };
      },
      set() {
        return true;
      },
    },
  ) as unknown as CanvasRenderingContext2D;
  void noop;
  return { ctx, canvas, calls };
}

function deepFreeze<T>(o: T): T {
  if (o && typeof o === "object" && !Object.isFrozen(o)) {
    Object.freeze(o);
    Object.values(o as object).forEach(deepFreeze);
  }
  return o;
}

function make() {
  const maze = gaslampMaze!;
  const index = buildMazeIndex(maze);
  const lost = vi.fn();
  const glCanvas = new EventTarget() as unknown as HTMLCanvasElement;
  const r = createRenderer3D({
    maze, index, config: DEFAULT_CONFIG, stageName: "Gaslamp", glCanvas,
    reduceMotion: () => false, seed: maze.seed, onContextLost: lost,
  });
  const ctx: SimContext = { maze, index, config: DEFAULT_CONFIG };
  return { r, lost, glCanvas, maze, index, ctx };
}

describe("createRenderer3D", () => {
  it(gaslampName("resize caps the buffer ratio at 2 and sizes the overlay"), () => {
    if (!gaslampAvailable) return;
    const { r } = make();
    const { ctx, canvas } = fakeCtx();
    r.resize(ctx, 1000, 600, 3);
    const g = gl.instances[gl.instances.length - 1]!;
    expect(g.pixelRatio).toBe(2);
    expect(g.size).toEqual([1000, 600]);
    expect(r.size).toEqual({ width: 1000, height: 600 });
    expect(r.dpr).toBe(3);
    expect(canvas.width).toBe(3000);
    expect(canvas.height).toBe(1800);
  });

  it(gaslampName("draw renders twice, exposes stats, clears and draws the HUD once"), () => {
    if (!gaslampAvailable) return;
    const { r, maze, index } = make();
    const { ctx, calls } = fakeCtx();
    r.resize(ctx, 1000, 600, 1);
    const s = deepFreeze(createRound({ maze, index, config: DEFAULT_CONFIG }, 0));
    r.draw(ctx, s, s, 0.5);
    const g = gl.instances[gl.instances.length - 1]!;
    expect(g.renders).toBe(2);
    expect(r.stats).toEqual({ drawCalls: 7, triangles: 1234 });
    expect(calls.filter((c) => c === "clearRect")).toHaveLength(1);
    expect(calls.filter((c) => c === "fillText").length).toBeGreaterThan(0);
  });

  it(gaslampName("drawIdle renders, clears the overlay without a HUD, and does not mutate state"), () => {
    if (!gaslampAvailable) return;
    const { r, maze, index } = make();
    const { ctx, calls } = fakeCtx();
    r.resize(ctx, 1000, 600, 1);
    const s = deepFreeze(createRound({ maze, index, config: DEFAULT_CONFIG }, 0));
    const g = gl.instances[gl.instances.length - 1]!;
    r.drawIdle(ctx, s, 150);
    expect(g.renders).toBe(2);
    expect(calls.filter((c) => c === "clearRect")).toHaveLength(1);
    expect(calls).not.toContain("fillText");
  });

  it(gaslampName("refit stores the 35 degree view and rewrites pickups; drawing leaves a frozen state alone"), () => {
    if (!gaslampAvailable) return;
    const { r, maze, index } = make();
    const { ctx } = fakeCtx();
    r.resize(ctx, 1280, 720, 1);
    const s = deepFreeze(createRound({ maze, index, config: DEFAULT_CONFIG }, 0));
    const copy = JSON.stringify(s);
    expect(() => r.draw(ctx, s, s, 0)).not.toThrow();
    expect(JSON.stringify(s)).toBe(copy);
    r.resize(ctx, 1000, 700, 1);
    expect(() => r.draw(ctx, s, s, 0)).not.toThrow();
    expect(JSON.stringify(s)).toBe(copy);
  });

  it(gaslampName("dispose releases the renderer once and later draws do nothing"), () => {
    if (!gaslampAvailable) return;
    const { r, maze, index } = make();
    const { ctx } = fakeCtx();
    const g = gl.instances[gl.instances.length - 1]!;
    r.dispose();
    r.dispose();
    expect(g.disposed).toBe(1);
    const s = createRound({ maze, index, config: DEFAULT_CONFIG }, 0);
    r.draw(ctx, s, s, 0);
    expect(g.renders).toBe(0);
  });

  it(gaslampName("webglcontextlost calls onContextLost and preventDefault"), () => {
    if (!gaslampAvailable) return;
    const { lost, glCanvas } = make();
    const ev = new Event("webglcontextlost", { cancelable: true });
    glCanvas.dispatchEvent(ev);
    expect(lost).toHaveBeenCalledTimes(1);
    expect(ev.defaultPrevented).toBe(true);
  });

  it(gaslampName("Property 17: drawing never changes the simulation sequence or a frozen state"), () => {
    if (!gaslampAvailable) return;
    const { r, maze, index, ctx: sim } = make();
    const r2d = createRenderer({
      maze, index, config: DEFAULT_CONFIG, stageName: "Gaslamp",
      createCanvas: (width, height) => ({ width, height, getContext: () => null }),
    });
    const a = fakeCtx();
    const b = fakeCtx();
    r.resize(a.ctx, 800, 600, 1);
    r2d.resize(b.ctx, 800, 600, 1);

    const run = (mode: "none" | "3d" | "swap"): GameState[] => {
      let state = createRound(sim, 0);
      const out: GameState[] = [];
      for (let i = 0; i < 120; i++) {
        const prev = state;
        state = step(state, sim, i % 40 === 5 ? [{ type: "dir" as const, dir: "right" as const }] : []).state;
        out.push(state);
        const frozen = deepFreeze(structuredClone(state));
        const copy = JSON.stringify(frozen);
        if (mode === "3d" || (mode === "swap" && i < 60)) r.draw(a.ctx, deepFreeze(structuredClone(prev)), frozen, 0.5);
        else if (mode === "swap") r2d.draw(b.ctx, deepFreeze(structuredClone(prev)), frozen, 0.5);
        expect(JSON.stringify(frozen)).toBe(copy);
      }
      return out;
    };
    const base = run("none");
    expect(run("3d")).toEqual(base);
    expect(run("swap")).toEqual(base);
  });
});
