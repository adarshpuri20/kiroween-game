import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { createApp, type AppDeps } from "../../game/app";
import type { Renderer } from "../../game/render/renderer";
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

function setup(initialSaved?: string) {
  const els: Record<string, FakeElement> = {};
  for (const id of [...Object.values(SHELL_IDS), "attribution", "reduce-motion"]) els[id] = new FakeElement();
  const storage = new Map<string, string>();
  if (initialSaved !== undefined) storage.set("woody.reduceMotion", initialSaved);

  // Fake idle scheduler: tracks live callbacks so leaks are visible.
  const live = new Map<number, (ts: number) => void>();
  let next = 1;
  const idleScheduler = {
    request: (cb: (ts: number) => void) => {
      live.set(next, cb);
      return next++;
    },
    cancel: (h: number) => void live.delete(h),
  };
  const ticks: number[] = [];
  let hidden = false;
  let visListener: () => void = () => undefined;

  const renderer: Renderer = {
    size: { width: 800, height: 600 },
    dpr: 1,
    draw: () => undefined,
    resize: () => undefined,
    monsterAnchors: () => [],
  };
  const deps: AppDeps = {
    doc: {
      documentElement: { classList: { toggle: () => undefined } },
      getElementById: (id) => els[id] ?? null,
      createElement: () => new FakeElement(),
    },
    eventTarget: { addEventListener: () => undefined, removeEventListener: () => undefined },
    getStorage: () => ({
      getItem: (k) => storage.get(k) ?? null,
      setItem: (k, v) => void storage.set(k, v),
    }),
    scheduler: { request: () => 0, cancel: () => undefined },
    ctx2d: { clearRect: () => undefined } as unknown as CanvasRenderingContext2D,
    measure: () => ({ cssWidth: 960, cssHeight: 640, dpr: 1 }),
    registry,
    makeRenderer: () => renderer,
    idleScheduler,
    drawStartFrame: (t) => void ticks.push(t),
    visibility: {
      isHidden: () => hidden,
      subscribe: (cb) => {
        visListener = cb;
        return () => {
          visListener = () => undefined;
        };
      },
    },
  };
  const app = createApp(deps)!;
  return {
    app,
    els,
    ticks,
    live,
    runFrame(): void {
      const [h, cb] = [...live.entries()][0] ?? [];
      if (h === undefined || !cb) return;
      live.delete(h);
      cb(0);
    },
    setHidden(v: boolean): void {
      hidden = v;
      visListener();
    },
    toggleMotion(on: boolean): void {
      els["reduce-motion"]!.checked = on;
      els["reduce-motion"]!.listeners["change"]!();
    },
  };
}

describe("start-screen idle loop", () => {
  it("runs on the start screen with Reduce_Motion off and advances a local tick", () => {
    const t = setup();
    expect(t.live.size).toBe(1);
    t.runFrame();
    t.runFrame();
    expect(t.ticks).toEqual([1, 2]);
    expect(t.live.size).toBe(1);
  });

  it("does not run when Reduce_Motion is on at start, and starts when it turns off", () => {
    const t = setup("true");
    expect(t.live.size).toBe(0);
    t.toggleMotion(false);
    expect(t.live.size).toBe(1);
  });

  it("stops when Reduce_Motion is toggled on", () => {
    const t = setup();
    t.toggleMotion(true);
    expect(t.live.size).toBe(0);
    expect(t.ticks).toEqual([]);
  });

  it("stops when the tab is hidden and resumes when visible", () => {
    const t = setup();
    t.setHidden(true);
    expect(t.live.size).toBe(0);
    t.setHidden(false);
    expect(t.live.size).toBe(1);
  });

  it("stops when a round starts and leaves Game_State to the round loop", () => {
    const t = setup();
    t.runFrame();
    t.els[SHELL_IDS.play]!.listeners["click"]!();
    // The loading panel is shown first; the round is built two frames later, once the panel has been painted.
    expect(t.app.getAppState().screen).toBe("loading");
    t.runFrame();
    t.runFrame();
    expect(t.ticks).toEqual([1]);
    expect(t.app.getAppState().screen).toBe("running");
    expect(t.live.size).toBe(0);
    const sim = t.app.getAppState().sim;
    t.runFrame();
    expect(t.ticks).toEqual([1]);
    expect(t.app.getAppState().sim).toBe(sim);
  });

  it("idle frames never change the app state", () => {
    const t = setup();
    const before = t.app.getAppState();
    for (let i = 0; i < 5; i++) t.runFrame();
    expect(t.app.getAppState()).toBe(before);
    expect(before.sim).toBeNull();
  });

  it("leaves no callback behind after dispose", () => {
    const t = setup();
    t.runFrame();
    t.app.dispose();
    expect(t.live.size).toBe(0);
  });
});
