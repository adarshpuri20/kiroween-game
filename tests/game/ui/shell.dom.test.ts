// @vitest-environment happy-dom
// Bug condition exploration (playtest-fixes task 1): the real index.html driven through the real shell.
// "Displayed" means no element on the path to the root has the hidden flag; the CSS side of
// [hidden] is checked in styles.test.ts.
// **Validates: Requirements 2.1, 2.2, 2.3, 2.7**
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../../../game/app";
import type { Renderer } from "../../../game/render/renderer";
import type { GameState } from "../../../game/sim/state";
import type { StageEntry } from "../../../game/stages";
import { createShell, type DocumentLike } from "../../../game/ui/shell";
import { shellModel, type AppState } from "../../../game/ui/shell-model";

// Vitest runs from the repo root; happy-dom makes import.meta.url a non-file URL.
const html = readFileSync(resolve(process.cwd(), "game/index.html"), "utf8");
const presetText = readFileSync(resolve(process.cwd(), "maze/presets/gaslamp.json"), "utf8");
const registry: StageEntry[] = [{ displayName: "Gaslamp", loadPresetText: () => presetText }];

function byId(id: string): HTMLElement {
  const el = document.getElementById(id);
  if (!el) throw new Error(`#${id} missing from index.html`);
  return el;
}

function displayed(el: HTMLElement | null): boolean {
  for (let n: HTMLElement | null = el; n; n = n.parentElement) if (n.hidden) return false;
  return true;
}

/** Text a player can see inside `el`: skips hidden subtrees. */
function visibleText(el: Element): string {
  if ((el as HTMLElement).hidden) return "";
  let out = "";
  for (const child of Array.from(el.childNodes)) {
    out += child.nodeType === 3 ? (child.textContent ?? "") : visibleText(child as Element);
    out += " ";
  }
  return out;
}

beforeEach(() => {
  const body = /<body>([\s\S]*)<\/body>/.exec(html)?.[1] ?? "";
  document.body.innerHTML = body.replace(/<script[\s\S]*?<\/script>/g, "");
});

const doc = (): DocumentLike => document as unknown as DocumentLike;
const noop = () => undefined;
const handlers = { onPlay: noop, onPlayAgain: noop, onChangeNeighbourhood: noop, onSelectStage: noop };

function applyScreen(sim: Partial<GameState> | null, screen: AppState["screen"] = "running"): void {
  const shell = createShell(doc(), handlers);
  if (!shell) throw new Error("index.html lacks a shell element");
  const state: AppState = { screen, selectedStageId: "", startError: null, sim: sim as GameState | null };
  shell.apply(shellModel(state, { registry, highScoreOf: () => 940 }));
}

describe("HTML shell on the real page", () => {
  it("hides the whole panel and the picker during countdown, playing and paused", () => {
    for (const screen of ["countdown", "playing", "paused"] as const) {
      applyScreen({ screen });
      expect(displayed(byId("panel")), `panel on ${screen}`).toBe(false);
      expect(displayed(byId("stage-picker-group")), `picker on ${screen}`).toBe(false);
    }
  });

  it("game over shows heading, final score, high score and no picker", () => {
    applyScreen({ screen: "gameOver", score: 940, highScore: 940, highScoreAtStart: 500 });
    const text = visibleText(byId("panel"));
    expect(text).toContain("The hunt is over.");
    expect(text).toContain("940");
    expect(text).toMatch(/High score\s+940/);
    expect(text).toContain("New high score!");
    expect(displayed(byId("stage-picker-group"))).toBe(false);
    expect(displayed(byId("play-again"))).toBe(true);
    expect(displayed(byId("change-neighbourhood"))).toBe(true);
  });

  it("stage cleared shows message, score and stage name and no picker", () => {
    applyScreen({ screen: "stageCleared", score: 940 });
    const text = visibleText(byId("panel"));
    expect(text).toContain("Stage cleared");
    expect(text).toContain("Score 940");
    expect(text).toContain("Gaslamp");
    expect(displayed(byId("stage-picker-group"))).toBe(false);
  });

  it("keeps the HTML attribution visible on every screen, including while a round runs", () => {
    let pending: ((ts: number) => void) | null = null;
    const fake: Renderer = { size: { width: 800, height: 600 }, dpr: 1, draw: noop, resize: noop, monsterAnchors: () => [] };
    const app = createApp({
      doc: doc(),
      eventTarget: { addEventListener: noop, removeEventListener: noop },
      getStorage: () => ({ getItem: () => null, setItem: noop }),
      scheduler: {
        request: (cb) => {
          pending = cb;
          return 1;
        },
        cancel: noop,
      },
      ctx2d: { clearRect: noop } as unknown as CanvasRenderingContext2D,
      measure: () => ({ cssWidth: 960, cssHeight: 640, dpr: 1 }),
      registry,
      makeRenderer: () => fake,
    });
    expect(app).not.toBeNull();
    const attribution = byId("attribution");
    expect(attribution.hidden).toBe(false);
    app!.startRound();
    expect(app!.getAppState().screen).toBe("running");
    expect(attribution.hidden).toBe(false);
    let ts = 0;
    for (let i = 0; i < 3; i++) {
      const cb = pending as ((t: number) => void) | null;
      if (!cb) break;
      ts += 17;
      cb(ts);
    }
    expect(attribution.hidden).toBe(false);
    app!.dispose();
  });
});
