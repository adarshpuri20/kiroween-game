import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { createApp, type AppDeps } from "../../game/app";
import { createCoordinator } from "../../game/agents/coordinator";

vi.mock("../../game/agents/coordinator", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../game/agents/coordinator")>();
  return { ...actual, createCoordinator: vi.fn(actual.createCoordinator) };
});
import type { Renderer, RendererOptions } from "../../game/render/renderer";
import type { StageEntry } from "../../game/stages";
import { SHELL_IDS } from "../../game/ui/shell";
import type { ElementLike } from "../../game/ui/shell";

class FakeElement implements ElementLike {
  hidden = false;
  textContent: string | null = "";
  value = "";
  checked = false;
  focused = 0;
  children: FakeElement[] = [];
  listeners: Record<string, () => void> = {};
  focus(): void {
    this.focused += 1;
  }
  setAttribute(): void {}
  appendChild(child: ElementLike): void {
    this.children.push(child as FakeElement);
  }
  addEventListener(type: string, listener: () => void): void {
    this.listeners[type] = listener;
  }
}

const presetText = readFileSync(new URL("../../maze/presets/gaslamp.json", import.meta.url), "utf8");
const goodRegistry: StageEntry[] = [{ displayName: "Gaslamp", loadPresetText: () => presetText }];

function setup(registry: StageEntry[] = goodRegistry, initialSaved?: string, extra: Partial<AppDeps> = {}) {
  const els: Record<string, FakeElement> = {};
  for (const id of [...Object.values(SHELL_IDS), "attribution", "reduce-motion"]) els[id] = new FakeElement();
  const rootClasses = new Set<string>();
  const rendererOptions: RendererOptions[] = [];
  const listeners: Record<string, ((e: unknown) => void)[]> = {};
  let pending: ((ts: number) => void) | null = null;
  let nextHandle = 1;
  const draws: number[] = [];
  const resizes: number[][] = [];
  const renderer: Renderer = {
    size: { width: 800, height: 600 },
    dpr: 1,
    draw: () => void draws.push(1),
    resize: (_c, w, h, d) => void resizes.push([w, h, d]),
    monsterAnchors: () => [],
  };
  const storage = new Map<string, string>();
  const deps: AppDeps = {
    doc: {
      documentElement: {
        classList: {
          toggle: (name: string, force?: boolean) => void (force ? rootClasses.add(name) : rootClasses.delete(name)),
        },
      },
      getElementById: (id) => els[id] ?? null,
      createElement: () => new FakeElement(),
    },
    eventTarget: {
      addEventListener: (t, l) => void (listeners[t] ??= []).push(l as (e: unknown) => void),
      removeEventListener: (t, l) => {
        listeners[t] = (listeners[t] ?? []).filter((x) => x !== l);
      },
    },
    getStorage: () => ({
      getItem: (k) => storage.get(k) ?? null,
      setItem: (k, v) => void storage.set(k, v),
    }),
    scheduler: {
      request: (cb) => {
        pending = cb;
        return nextHandle++;
      },
      cancel: () => {
        pending = null;
      },
    },
    ctx2d: { clearRect: () => undefined } as unknown as CanvasRenderingContext2D,
    measure: () => ({ cssWidth: 960, cssHeight: 640, dpr: 2 }),
    registry,
    makeRenderer: (options) => {
      rendererOptions.push(options);
      return renderer;
    },
    ...extra,
  };
  if (initialSaved !== undefined) storage.set("woody.reduceMotion", initialSaved);
  const app = createApp(deps)!;
  let ts = 0;
  return {
    app,
    els,
    storage,
    rootClasses,
    rendererOptions,
    draws,
    resizes,
    isScheduled: () => pending !== null,
    frames(count: number): void {
      for (let i = 0; i < count; i++) {
        const cb = pending;
        if (!cb) return;
        ts += 1000 / 60;
        cb(ts);
      }
    },
    key(code: string, tagName = "BODY") {
      let prevented = false;
      for (const l of listeners["keydown"] ?? []) {
        l({ code, repeat: false, target: { tagName }, preventDefault: () => (prevented = true) });
      }
      return prevented;
    },
    fire(type: string): void {
      for (const l of listeners[type] ?? []) l({});
    },
  };
}

describe("app", () => {
  it("shows the start screen first with the stage picker and high score line", () => {
    const t = setup();
    expect(t.app.getAppState().screen).toBe("start");
    expect(t.els[SHELL_IDS.highScoreLine]!.textContent).toBe("High score: 0");
    expect(t.els[SHELL_IDS.stageSelect]!.children.length).toBe(1);
    expect(t.els["attribution"]!.hidden).toBe(false);
  });

  it("Play starts a countdown round on the selected Stage", () => {
    const t = setup();
    t.els[SHELL_IDS.play]!.listeners["click"]!();
    const s = t.app.getAppState();
    expect(s.screen).toBe("running");
    expect(s.sim?.screen).toBe("countdown");
    expect(s.sim?.lives).toBe(3);
    expect(s.selectedStageId).toBe(t.els[SHELL_IDS.stageSelect]!.children[0]!.value);
    expect(t.isScheduled()).toBe(true);
    expect(t.resizes).toEqual([[960, 640, 2]]);
    t.frames(2);
    // One warm-up draw of the initial state under the loading panel, then one per frame.
    expect(t.draws.length).toBe(3);
    expect(t.els["attribution"]!.hidden).toBe(false);
  });

  it("Enter and Space start the round unless a control handles the key", () => {
    for (const code of ["Enter", "Space"]) {
      const t = setup();
      expect(t.key(code, "BUTTON")).toBe(false);
      expect(t.app.getAppState().screen).toBe("start");
      expect(t.key(code)).toBe(true);
      expect(t.app.getAppState().screen).toBe("running");
    }
  });

  it("keeps the start screen with a message when the Maze cannot be built", () => {
    const t = setup([{ displayName: "Broken", loadPresetText: () => "not json" }]);
    t.els[SHELL_IDS.play]!.listeners["click"]!();
    const s = t.app.getAppState();
    expect(s.screen).toBe("start");
    expect(s.startError).toMatch(/Could not build the maze/);
    expect(t.els[SHELL_IDS.errorArea]!.hidden).toBe(false);
    expect(t.els[SHELL_IDS.errorArea]!.textContent).toBe(s.startError);
    expect(t.isScheduled()).toBe(false);
  });

  it("Change neighbourhood returns to the start screen", () => {
    const t = setup();
    t.els[SHELL_IDS.play]!.listeners["click"]!();
    t.frames(1);
    t.els[SHELL_IDS.changeNeighbourhood]!.listeners["click"]!();
    expect(t.app.getAppState().screen).toBe("start");
    expect(t.isScheduled()).toBe(false);
    expect(t.els[SHELL_IDS.play]!.hidden).toBe(false);
    expect(t.els["attribution"]!.hidden).toBe(false);
  });

  it("Play again resets score, lives and the countdown", () => {
    const t = setup();
    t.els[SHELL_IDS.play]!.listeners["click"]!();
    t.frames(200);
    expect(t.app.getAppState().sim?.screen).toBe("playing");
    t.els[SHELL_IDS.playAgain]!.listeners["click"]!();
    const sim = t.app.getAppState().sim!;
    expect(sim.screen).toBe("countdown");
    expect(sim.tick).toBe(0);
    expect(sim.score).toBe(0);
    expect(sim.lives).toBe(3);
  });

  describe("Reduce_Motion checkbox", () => {
    it("starts unchecked by default and follows a saved value", () => {
      const off = setup();
      expect(off.els["reduce-motion"]!.checked).toBe(false);
      expect(off.rootClasses.has("reduce-motion")).toBe(false);
      const on = setup(goodRegistry, "true");
      expect(on.els["reduce-motion"]!.checked).toBe(true);
      expect(on.rootClasses.has("reduce-motion")).toBe(true);
    });

    it("a change saves the value and the next frame reads it", () => {
      const t = setup();
      t.els[SHELL_IDS.play]!.listeners["click"]!();
      const read = t.rendererOptions[0]!.reduceMotion!;
      expect(read()).toBe(false);
      t.els["reduce-motion"]!.checked = true;
      t.els["reduce-motion"]!.listeners["change"]!();
      expect(t.storage.get("woody.reduceMotion")).toBe("true");
      expect(read()).toBe(true);
      expect(t.rootClasses.has("reduce-motion")).toBe(true);
      t.els["reduce-motion"]!.checked = false;
      t.els["reduce-motion"]!.listeners["change"]!();
      expect(read()).toBe(false);
      expect(t.rootClasses.has("reduce-motion")).toBe(false);
    });

    it("Space on the checkbox does not start the round and a change event toggles it", () => {
      const t = setup();
      expect(t.key("Space", "INPUT")).toBe(false);
      expect(t.app.getAppState().screen).toBe("start");
      t.els["reduce-motion"]!.checked = true;
      t.els["reduce-motion"]!.listeners["change"]!();
      expect(t.storage.get("woody.reduceMotion")).toBe("true");
    });

    it("produces identical Game_State sequences with the setting on and off", () => {
      const run = (saved: string) => {
        const t = setup(goodRegistry, saved);
        t.els[SHELL_IDS.play]!.listeners["click"]!();
        t.frames(300);
        return t.app.getAppState().sim;
      };
      expect(run("true")).toEqual(run("false"));
    });
  });

  describe("street-name labels", () => {
    const namesText = readFileSync(new URL("../../maze/presets/gaslamp.names.json", import.meta.url), "utf8");
    const agents = { client: null, now: () => 0, isDev: false, warn: () => undefined };

    it("passes non-empty labels to the coordinator on a Gaslamp round", () => {
      const mock = vi.mocked(createCoordinator);
      mock.mockClear();
      const t = setup(
        [{ displayName: "Gaslamp", loadPresetText: () => presetText, loadNamesText: () => namesText }],
        undefined,
        { agents },
      );
      t.els[SHELL_IDS.play]!.listeners["click"]!();
      expect(mock).toHaveBeenCalledTimes(1);
      const labels = mock.mock.calls[0]![0].labels;
      expect(labels).toBeDefined();
      expect(labels!.size).toBeGreaterThan(0);
    });

    it("a stub entry without loadNamesText still starts, with empty labels", () => {
      const mock = vi.mocked(createCoordinator);
      mock.mockClear();
      const t = setup([{ displayName: "Gaslamp", loadPresetText: () => presetText }], undefined, { agents });
      t.els[SHELL_IDS.play]!.listeners["click"]!();
      expect(t.app.getAppState().screen).toBe("running");
      expect(mock.mock.calls[0]![0].labels!.size).toBe(0);
    });

    it("a throwing loadNamesText still starts the round", () => {
      const t = setup(
        [{ displayName: "Gaslamp", loadPresetText: () => presetText, loadNamesText: () => { throw new Error("x"); } }],
        undefined,
        { agents },
      );
      t.els[SHELL_IDS.play]!.listeners["click"]!();
      expect(t.app.getAppState().screen).toBe("running");
    });
  });

  it("refits the renderer on window resize", () => {
    const t = setup();
    t.els[SHELL_IDS.play]!.listeners["click"]!();
    t.fire("resize");
    expect(t.resizes.length).toBe(2);
  });
});

describe("createApp steering setting (steering-and-home 1.4)", () => {
  it("puts the steering read at round start into the round config", () => {
    let mode: "screen" | "woody" = "screen";
    const t = setup(goodRegistry, undefined, { steering: () => mode });
    mode = "woody";
    t.els[SHELL_IDS.play]!.listeners["click"]!();
    expect(t.rendererOptions[0]!.config.steering).toBe("woody");
  });

  it("uses screen steering when no steering getter is passed (play-feel 2.1)", () => {
    const t = setup();
    t.els[SHELL_IDS.play]!.listeners["click"]!();
    expect(t.rendererOptions[0]!.config.steering).toBe("screen");
  });
});

describe("createApp pause panel buttons (steering-and-home 3.2)", () => {
  function pausedRound() {
    const t = setup();
    t.els[SHELL_IDS.play]!.listeners["click"]!();
    for (let i = 0; i < 40 && t.app.getAppState().sim?.screen !== "playing"; i++) t.frames(30);
    expect(t.app.getAppState().sim?.screen).toBe("playing");
    t.key("KeyP");
    t.frames(2);
    expect(t.app.getAppState().sim?.screen).toBe("paused");
    return t;
  }

  it("Resume pushes the pause event and the round plays again", () => {
    const t = pausedRound();
    t.els[SHELL_IDS.resume]!.listeners["click"]!();
    t.frames(2);
    expect(t.app.getAppState().sim?.screen).toBe("playing");
  });

  it("Resume does nothing when the round is not paused", () => {
    const t = pausedRound();
    t.els[SHELL_IDS.resume]!.listeners["click"]!();
    t.frames(2);
    t.els[SHELL_IDS.resume]!.listeners["click"]!(); // stale click while playing must not pause
    t.frames(2);
    expect(t.app.getAppState().sim?.screen).toBe("playing");
  });

  it("Main menu returns to the start screen on the same Stage, and Play starts a fresh round", () => {
    const t = pausedRound();
    const stageId = t.app.getAppState().selectedStageId;
    t.els[SHELL_IDS.mainMenu]!.listeners["click"]!();
    const s = t.app.getAppState();
    expect(s.screen).toBe("start");
    expect(s.selectedStageId).toBe(stageId);
    t.els[SHELL_IDS.play]!.listeners["click"]!();
    const fresh = t.app.getAppState().sim!;
    expect(t.app.getAppState().screen).toBe("running");
    expect(fresh.screen).toBe("countdown");
    expect(fresh.tick).toBe(0);
    t.frames(2);
    expect(t.app.getAppState().sim?.screen).toBe("countdown");
  });
});
