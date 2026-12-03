import { STAGE_LIST } from "../../../game/stages";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { contrastRatio } from "../../../game/render/palette";
import { shellModel } from "../../../game/ui/shell-model";
import type { AppState } from "../../../game/ui/shell-model";
import { createShell, SHELL_IDS } from "../../../game/ui/shell";
import type { DocumentLike, ElementLike } from "../../../game/ui/shell";
import type { GameState } from "../../../game/sim/state";

class FakeElement implements ElementLike {
  hidden = false;
  textContent: string | null = "";
  value = "";
  focused = 0;
  attrs: Record<string, string> = {};
  children: FakeElement[] = [];
  listeners: Record<string, () => void> = {};
  focus(): void {
    this.focused += 1;
  }
  setAttribute(name: string, value: string): void {
    this.attrs[name] = value;
  }
  appendChild(child: ElementLike): void {
    this.children.push(child as FakeElement);
  }
  addEventListener(type: string, listener: () => void): void {
    this.listeners[type] = listener;
  }
}

function makeDoc(): { doc: DocumentLike; els: Record<string, FakeElement> } {
  const els: Record<string, FakeElement> = {};
  for (const id of Object.values(SHELL_IDS)) els[id] = new FakeElement();
  const doc: DocumentLike = {
    getElementById: (id) => els[id] ?? null,
    createElement: () => new FakeElement(),
  };
  return { doc, els };
}

const noop = (): void => undefined;
const handlers = {
  onPlay: noop,
  onPlayAgain: noop,
  onChangeNeighbourhood: noop,
  onSelectStage: (_id: string): void => undefined,
};

function running(screen: GameState["screen"]): AppState {
  return {
    screen: "running",
    selectedStageId: "",
    startError: null,
    sim: { screen } as GameState,
  };
}

const start: AppState = { screen: "start", selectedStageId: "", startError: null, sim: null };

describe("shell", () => {
  it("returns null when the page lacks an element", () => {
    const { doc } = makeDoc();
    const broken: DocumentLike = {
      ...doc,
      getElementById: (id) => (id === SHELL_IDS.play ? null : doc.getElementById(id)),
    };
    expect(createShell(broken, handlers)).toBeNull();
  });

  it("shows start controls, hides the rest, focuses the Play button", () => {
    const { doc, els } = makeDoc();
    const shell = createShell(doc, handlers)!;
    shell.apply(shellModel(start, { highScoreOf: () => 120 }));
    expect(els[SHELL_IDS.play]!.hidden).toBe(false);
    expect(els[SHELL_IDS.stagePickerGroup]!.hidden).toBe(false);
    expect(els[SHELL_IDS.highScoreLine]!.hidden).toBe(false);
    expect(els[SHELL_IDS.playAgain]!.hidden).toBe(true);
    expect(els[SHELL_IDS.changeNeighbourhood]!.hidden).toBe(true);
    expect(els[SHELL_IDS.errorArea]!.hidden).toBe(true);
    expect(els[SHELL_IDS.play]!.focused).toBe(1);
    expect(els[SHELL_IDS.highScoreLine]!.textContent).toBe("High score: 120");
    expect(els[SHELL_IDS.stageSelect]!.children.length).toBe(STAGE_LIST.length);
  });

  it("names the Stage in the canvas label", () => {
    const { doc, els } = makeDoc();
    createShell(doc, handlers)!.apply(shellModel(start));
    expect(els[SHELL_IDS.canvas]!.attrs["aria-label"]).toContain("Gaslamp");
  });

  it("shows the error message on a failed start", () => {
    const { doc, els } = makeDoc();
    createShell(doc, handlers)!.apply(shellModel({ ...start, startError: "Preset is broken" }));
    expect(els[SHELL_IDS.errorArea]!.hidden).toBe(false);
    expect(els[SHELL_IDS.errorArea]!.textContent).toBe("Preset is broken");
  });

  it("shows game over controls, focuses Play again, sets the live region", () => {
    const { doc, els } = makeDoc();
    const shell = createShell(doc, handlers)!;
    shell.apply(shellModel(start));
    shell.apply(shellModel(running("gameOver")));
    expect(els[SHELL_IDS.play]!.hidden).toBe(true);
    expect(els[SHELL_IDS.stagePickerGroup]!.hidden).toBe(true);
    expect(els[SHELL_IDS.playAgain]!.hidden).toBe(false);
    expect(els[SHELL_IDS.changeNeighbourhood]!.hidden).toBe(false);
    expect(els[SHELL_IDS.playAgain]!.focused).toBe(1);
    expect(els[SHELL_IDS.liveRegion]!.textContent).toBe("Game over");
  });

  it("hides every control while playing and announces stage cleared", () => {
    const { doc, els } = makeDoc();
    const shell = createShell(doc, handlers)!;
    shell.apply(shellModel(running("playing")));
    for (const id of [
      SHELL_IDS.play,
      SHELL_IDS.playAgain,
      SHELL_IDS.changeNeighbourhood,
      SHELL_IDS.resume,
      SHELL_IDS.mainMenu,
    ]) {
      expect(els[id]!.hidden).toBe(true);
    }
    expect(els[SHELL_IDS.liveRegion]!.textContent).toBe("");
    shell.apply(shellModel(running("stageCleared")));
    expect(els[SHELL_IDS.liveRegion]!.textContent).toBe("Stage cleared");
  });

  it("wires the handlers", () => {
    const { doc, els } = makeDoc();
    const calls: string[] = [];
    createShell(doc, {
      onPlay: () => calls.push("play"),
      onPlayAgain: () => calls.push("again"),
      onChangeNeighbourhood: () => calls.push("change"),
      onSelectStage: (id) => calls.push(`select:${id}`),
    });
    els[SHELL_IDS.play]!.listeners["click"]!();
    els[SHELL_IDS.playAgain]!.listeners["click"]!();
    els[SHELL_IDS.changeNeighbourhood]!.listeners["click"]!();
    els[SHELL_IDS.stageSelect]!.value = "abc";
    els[SHELL_IDS.stageSelect]!.listeners["change"]!();
    expect(calls).toEqual(["play", "again", "change", "select:abc"]);
  });
});

describe("shell page files", () => {
  const html = readFileSync(new URL("../../../game/index.html", import.meta.url), "utf8");
  const css = readFileSync(new URL("../../../game/styles.css", import.meta.url), "utf8");

  it("has labelled controls, a status live region and a canvas role", () => {
    expect(html).toContain('<label for="stage-select">Neighbourhood</label>');
    expect(html).toMatch(/id="live-region"[^>]*role="status"[^>]*aria-live="polite"/);
    expect(html).toMatch(/<canvas[^>]*role="img"[^>]*aria-label=/);
    for (const name of [">Play<", ">Play again<", ">Change neighbourhood<"]) {
      expect(html).toContain(name);
    }
  });

  it("uses a 3 px focus outline with at least 3:1 contrast on the page and panel", () => {
    expect(css).toMatch(/:focus-visible[^}]*outline:\s*3px solid var\(--focus\)/);
    const colour = (name: string): string => new RegExp(`--${name}:\\s*(#[0-9a-f]{6})`, "i").exec(css)![1]!;
    expect(contrastRatio(colour("focus"), colour("bg"))).toBeGreaterThanOrEqual(3);
    expect(contrastRatio(colour("focus"), colour("panel"))).toBeGreaterThanOrEqual(3);
  });
});
