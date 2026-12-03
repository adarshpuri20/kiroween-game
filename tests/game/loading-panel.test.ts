// Tests for R-17: the loading panel must always be dismissed on error.
// A throw inside the `next` callback (or inside `finishStart`) must call `fail`, which resets
// appState.screen to "start" and re-enables the Play button.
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
  appendChild(child: ElementLike): void { this.children.push(child as FakeElement); }
  addEventListener(type: string, listener: () => void): void { this.listeners[type] = listener; }
}

const presetText = readFileSync(new URL("../../maze/presets/gaslamp.json", import.meta.url), "utf8");
const registry: StageEntry[] = [{ displayName: "Gaslamp", loadPresetText: () => presetText }];

/** Build deps with a synchronous scheduler; `loadCity` resolves immediately; `makeRenderer` optionally throws. */
function setup(opts: { rendererThrows?: boolean; nextCallbackThrows?: boolean } = {}) {
  const els: Record<string, FakeElement> = {};
  for (const id of [...Object.values(SHELL_IDS), "attribution", "reduce-motion"]) els[id] = new FakeElement();
  const storage = new Map<string, string>();

  // Synchronous idle scheduler that runs the next queued callback on `flush()`.
  const queue: Array<(ts: number) => void> = [];
  let handle = 1;
  const idleScheduler = {
    request: (cb: (ts: number) => void): number => { queue.push(cb); return handle++; },
    cancel: (): void => { queue.pop(); },
  };

  function flush(count = 5): void {
    for (let i = 0; i < count; i++) {
      const cb = queue.shift();
      if (cb) cb(0);
    }
  }

  const renderer: Renderer = {
    size: { width: 800, height: 600 },
    dpr: 1,
    draw: () => undefined,
    resize: () => {
      if (opts.rendererThrows) throw new Error("resize exploded");
    },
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
    // The main scheduler is used by the game loop; use a no-op here as we don't run a full round.
    scheduler: { request: () => 0, cancel: () => undefined },
    ctx2d: { clearRect: () => undefined } as unknown as CanvasRenderingContext2D,
    measure: () => ({ cssWidth: 960, cssHeight: 640, dpr: 1 }),
    registry,
    makeRenderer: () => renderer,
    // The load always resolves to null (buildings optional); what matters is what `next` does.
    loadCity: () => Promise.resolve(null),
    idleScheduler,
  };
  const app = createApp(deps)!;
  return { app, els, flush };
}

describe("loading panel — error recovery (R-17)", () => {
  it("hides the panel and restores the start screen when renderer.resize throws inside the next callback", async () => {
    const t = setup({ rendererThrows: true });

    // Click play to go to the loading screen.
    t.els[SHELL_IDS.play]!.listeners["click"]!();
    expect(t.app.getAppState().screen).toBe("loading");

    // Run the two afterPaint frames so the callback fires.
    t.flush(2);

    // The loadCity promise resolves; wait for it and the microtask queue.
    await Promise.resolve();
    await Promise.resolve();

    // After the throw inside next, the app must be back on "start", not stuck on "loading".
    expect(t.app.getAppState().screen).toBe("start");
  });

  it("restores the Play button (screen is start) when loadCityThen's next callback throws", async () => {
    const t = setup({ rendererThrows: true });

    t.els[SHELL_IDS.play]!.listeners["click"]!();
    t.flush(2);
    await Promise.resolve();
    await Promise.resolve();

    // The app must accept a second startRound (Play button is usable again).
    expect(t.app.getAppState().screen).toBe("start");
    // A second click should put us back to loading (not silently fail or stay on start).
    t.els[SHELL_IDS.play]!.listeners["click"]!();
    expect(t.app.getAppState().screen).toBe("loading");
  });
});
