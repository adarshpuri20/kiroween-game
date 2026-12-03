// @vitest-environment happy-dom
// Pause panel (steering-and-home task 3.1): model, real markup and handlers.
// **Validates: Requirements 3.1**
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import type { GameState } from "../../../game/sim/state";
import { createShell, type DocumentLike } from "../../../game/ui/shell";
import { shellModel, type AppState } from "../../../game/ui/shell-model";

const html = readFileSync(resolve(process.cwd(), "game/index.html"), "utf8");
const noop = (): void => undefined;

const stateOf = (screen: GameState["screen"]): AppState => ({
  screen: "running",
  selectedStageId: "",
  startError: null,
  sim: { screen } as GameState,
});

beforeEach(() => {
  const body = /<body>([\s\S]*)<\/body>/.exec(html)?.[1] ?? "";
  document.body.innerHTML = body.replace(/<script[\s\S]*?<\/script>/g, "");
});

const doc = (): DocumentLike => document as unknown as DocumentLike;
const byId = (id: string): HTMLElement => document.getElementById(id)!;

describe("pause panel model", () => {
  it("shows the Paused panel with Resume and Main menu and focuses Resume", () => {
    const m = shellModel(stateOf("paused"));
    expect(m.panel.visible).toBe(true);
    expect(m.panel.title).toBe("Paused");
    expect(m.panel.resultLines).toEqual(["Press P or Esc to resume."]);
    expect(m.visibleControls).toEqual(["resume", "mainMenu"]);
    expect(m.focusTarget).toBe("resume");
    expect(m.liveMessage).toBe("Paused");
    expect(m.badgeVisible).toBe(true);
  });

  it("offers no pause controls on other screens", () => {
    for (const s of ["countdown", "playing", "gameOver", "stageCleared"] as const) {
      const m = shellModel(stateOf(s));
      expect(m.visibleControls).not.toContain("resume");
      expect(m.visibleControls).not.toContain("mainMenu");
    }
  });
});

describe("pause panel on the real page", () => {
  it("shows only Resume and Main menu while paused, with Resume focused", () => {
    const shell = createShell(doc(), { onPlay: noop, onPlayAgain: noop, onChangeNeighbourhood: noop, onSelectStage: noop })!;
    shell.apply(shellModel(stateOf("paused")));
    expect(byId("panel").hidden).toBe(false);
    expect(byId("panel-title").textContent).toBe("Paused");
    expect(byId("resume").hidden).toBe(false);
    expect(byId("main-menu").hidden).toBe(false);
    expect(byId("play").hidden).toBe(true);
    expect(byId("play-again").hidden).toBe(true);
    expect(byId("change-neighbourhood").hidden).toBe(true);
    expect(document.activeElement).toBe(byId("resume"));
    shell.apply(shellModel(stateOf("playing")));
    expect(byId("panel").hidden).toBe(true);
    expect(byId("resume").hidden).toBe(true);
    expect(byId("main-menu").hidden).toBe(true);
  });

  it("buttons are real, labelled buttons", () => {
    expect(byId("resume").tagName).toBe("BUTTON");
    expect(byId("resume").textContent).toBe("Resume");
    expect(byId("main-menu").tagName).toBe("BUTTON");
    expect(byId("main-menu").textContent).toBe("Main menu");
  });

  it("clicks call onResume and onMainMenu", () => {
    const calls: string[] = [];
    createShell(doc(), {
      onPlay: noop,
      onPlayAgain: noop,
      onChangeNeighbourhood: noop,
      onSelectStage: noop,
      onResume: () => calls.push("resume"),
      onMainMenu: () => calls.push("menu"),
    });
    byId("resume").click();
    byId("main-menu").click();
    expect(calls).toEqual(["resume", "menu"]);
  });
});
