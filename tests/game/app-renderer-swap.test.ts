// Async renderer start and the context-loss swap to Renderer_2D (render-3d 1.4, 1.5, 3.1-3.8, 11.11).
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { createApp, type AppDeps } from "../../game/app";
import type { GameState } from "../../game/sim/state";
import type { Renderer, RendererOptions } from "../../game/render/renderer";
import type { StageEntry } from "../../game/stages";
import { SHELL_IDS } from "../../game/ui/shell";
import type { ElementLike } from "../../game/ui/shell";

class FakeElement implements ElementLike {
  hidden = false;
  textContent: string | null = "";
  value = "";
  checked = false;
  children: FakeElement[] = [];
  listeners: Record<string, () => void> = {};
  focus(): void {}
  setAttribute(): void {}
  appendChild(child: ElementLike): void {
    this.children.push(child as FakeElement);
  }
  addEventListener(type: string, listener: () => void): void {
    this.listeners[type] = listener;
  }
}

const presetText = readFileSync(new URL("../../maze/presets/gaslamp.json", import.meta.url), "utf8");
const registry: StageEntry[] = [{ displayName: "Gaslamp", loadPresetText: () => presetText }];

type FakeRenderer = Renderer & { name: string; drawn: GameState[]; disposed: number; resized: number };

function fakeRenderer(name: string, withDispose: boolean): FakeRenderer {
  const r = {
    name,
    drawn: [] as GameState[],
    disposed: 0,
    resized: 0,
    size: { width: 800, height: 600 },
    dpr: 1,
    draw(_c: unknown, _p: GameState, s: GameState) {
      r.drawn.push(s);
    },
    resize() {
      r.resized += 1;
    },
    monsterAnchors: () => [],
  } as unknown as FakeRenderer;
  if (withDispose) (r as { dispose?: () => void }).dispose = () => void (r.disposed += 1);
  return r;
}

function setup() {
  const els: Record<string, FakeElement> = {};
  for (const id of [...Object.values(SHELL_IDS), "attribution", "reduce-motion"]) els[id] = new FakeElement();
  const listeners: Record<string, ((e: unknown) => void)[]> = {};
  let pending: ((ts: number) => void) | null = null;
  const storage = new Map<string, string>();
  const gl = fakeRenderer("3d", true);
  const fallbacks: FakeRenderer[] = [];
  let factoryCalls = 0;
  let unmounts = 0;
  let resolveFactory: ((r: Renderer) => void) | null = null;
  let async = false;
  const deps: AppDeps = {
    doc: { getElementById: (id) => els[id] ?? null, createElement: () => new FakeElement() },
    eventTarget: {
      addEventListener: (t, l) => void (listeners[t] ??= []).push(l as (e: unknown) => void),
      removeEventListener: () => undefined,
    },
    getStorage: () => ({ getItem: (k) => storage.get(k) ?? null, setItem: (k, v) => void storage.set(k, v) }),
    scheduler: {
      request: (cb) => {
        pending = cb;
        return 1;
      },
      cancel: () => {
        pending = null;
      },
    },
    ctx2d: { clearRect: () => undefined } as unknown as CanvasRenderingContext2D,
    measure: () => ({ cssWidth: 960, cssHeight: 640, dpr: 2 }),
    registry,
    makeRenderer: () => {
      factoryCalls += 1;
      if (!async) return gl;
      return new Promise<Renderer>((resolve) => {
        resolveFactory = resolve;
      });
    },
    make2d: (_o: RendererOptions) => {
      const f = fakeRenderer("2d", false);
      fallbacks.push(f);
      return f;
    },
    unmountGlCanvas: () => void (unmounts += 1),
  };
  const app = createApp(deps)!;
  let ts = 0;
  return {
    app,
    els,
    gl,
    fallbacks,
    calls: () => factoryCalls,
    unmounts: () => unmounts,
    resolve: (r: Renderer) => resolveFactory?.(r),
    setAsync: (v: boolean) => void (async = v),
    isScheduled: () => pending !== null,
    frames(count: number): void {
      for (let i = 0; i < count; i++) {
        const cb = pending;
        if (!cb) return;
        ts += 1000 / 60;
        cb(ts);
      }
    },
    key(code: string) {
      let prevented = false;
      for (const l of listeners["keydown"] ?? []) {
        l({ code, repeat: false, target: { tagName: "BODY" }, preventDefault: () => (prevented = true) });
      }
      return prevented;
    },
  };
}

describe("context-loss swap", () => {
  it("swaps to 2D on the same state, disposes 3D once, unmounts the canvas, shows no message", () => {
    const t = setup();
    t.app.startRound();
    t.frames(5);
    const before = t.gl.drawn.at(-1)!;
    const glDraws = t.gl.drawn.length;

    t.app.onContextLost();
    expect(t.fallbacks).toHaveLength(1);
    expect(t.fallbacks[0]!.resized).toBe(1);
    expect(t.gl.disposed).toBe(1);
    expect(t.unmounts()).toBe(1);
    expect(t.isScheduled()).toBe(true);
    expect(t.app.getAppState().screen).toBe("running");

    t.frames(1);
    expect(t.gl.drawn.length).toBe(glDraws);
    expect(t.fallbacks[0]!.drawn).toHaveLength(1);
    const after = t.fallbacks[0]!.drawn[0]!;
    expect(after.tick).toBeGreaterThanOrEqual(before.tick);
    expect(after.score).toBe(before.score);
    expect(after.lives).toBe(before.lives);
    expect(after.screen).toBe(before.screen);
    expect(t.els[SHELL_IDS.errorArea]!.textContent).toBe("");
  });

  it("ignores a second loss and never disposes twice", () => {
    const t = setup();
    t.app.startRound();
    t.app.onContextLost();
    t.app.onContextLost();
    expect(t.fallbacks).toHaveLength(1);
    expect(t.gl.disposed).toBe(1);
  });

  it("does nothing without a round or on a 2D round", () => {
    const t = setup();
    t.app.onContextLost();
    expect(t.fallbacks).toHaveLength(0);
    expect(t.unmounts()).toBe(0);
  });

  it("runs the factory again on the next round", () => {
    const t = setup();
    t.app.startRound();
    t.app.onContextLost();
    t.app.changeNeighbourhood();
    t.app.startRound();
    expect(t.calls()).toBe(2);
  });
});

describe("async start", () => {
  it("ignores a second start while the factory loads", () => {
    const t = setup();
    t.setAsync(true);
    t.app.startRound();
    t.app.startRound();
    t.key("Enter");
    expect(t.calls()).toBe(1);
    expect(t.app.getAppState().screen).toBe("loading");
  });

  it("starts the round once the renderer resolves", async () => {
    const t = setup();
    t.setAsync(true);
    t.app.startRound();
    t.resolve(t.gl);
    await Promise.resolve();
    expect(t.app.getAppState().screen).toBe("running");
    expect(t.gl.resized).toBe(1);
  });

  it("discards and disposes the renderer when the app is disposed during the load", async () => {
    const t = setup();
    t.setAsync(true);
    t.app.startRound();
    t.app.dispose();
    t.resolve(t.gl);
    await Promise.resolve();
    expect(t.gl.disposed).toBe(1);
    expect(t.app.getAppState().screen).toBe("loading");
    expect(t.isScheduled()).toBe(false);
  });

  it("shows the loading panel while loading and ignores Enter there", () => {
    const t = setup();
    t.setAsync(true);
    t.app.startRound();
    expect(t.app.getAppState().screen).toBe("loading");
    expect(t.key("Enter")).toBe(false);
    expect(t.calls()).toBe(1);
  });
});
