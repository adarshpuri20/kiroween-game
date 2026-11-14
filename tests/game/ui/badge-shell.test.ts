// @vitest-environment happy-dom
// monster-agents task 8.2: the Agents badge in the real page, driven through the real shell.
// **Validates: Requirements 12.1, 12.4, 12.5, 18.9, 18.13**
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { badgeView, type BadgeSource } from "../../../game/agents/badge-model";
import type { GameState } from "../../../game/sim/state";
import { createShell, type DocumentLike, type Shell } from "../../../game/ui/shell";
import { shellModel, type AppState } from "../../../game/ui/shell-model";

const html = readFileSync(resolve(process.cwd(), "game/index.html"), "utf8");
const noop = () => undefined;
const handlers = { onPlay: noop, onPlayAgain: noop, onChangeNeighbourhood: noop, onSelectStage: noop };

let shell: Shell;

beforeEach(() => {
  const body = /<body>([\s\S]*)<\/body>/.exec(html)?.[1] ?? "";
  document.body.innerHTML = body.replace(/<script[\s\S]*?<\/script>/g, "");
  const made = createShell(document as unknown as DocumentLike, handlers);
  if (!made) throw new Error("index.html lacks a shell element");
  shell = made;
});

const badge = (): HTMLElement => document.getElementById("agents-badge") as HTMLElement;

function show(screen: "menu" | GameState["screen"], urlSet: boolean, sources: (BadgeSource | null)[]): void {
  const state: AppState =
    screen === "menu"
      ? { screen: "start", selectedStageId: "", startError: null, sim: null }
      : { screen: "running", selectedStageId: "", startError: null, sim: { screen } as GameState };
  shell.setBadge(badgeView({ urlSet, sources }));
  shell.apply(shellModel(state));
}

describe("Agents badge in the shell", () => {
  it("is hidden on the menu", () => {
    show("menu", true, ["server"]);
    expect(badge().hidden).toBe(true);
  });

  it("is shown while playing and paused, hidden on countdown and game over", () => {
    show("playing", false, []);
    expect(badge().hidden).toBe(false);
    show("paused", false, []);
    expect(badge().hidden).toBe(false);
    show("countdown", false, []);
    expect(badge().hidden).toBe(true);
    show("gameOver", false, []);
    expect(badge().hidden).toBe(true);
  });

  it("says local before the first Beat", () => {
    show("playing", true, [null, null, null, null]);
    expect(badge().textContent).toBe("Agents: local");
  });

  it("says local when the URL is unset, even if every source is server", () => {
    show("playing", false, ["server", "server"]);
    expect(badge().textContent).toBe("Agents: local");
    expect(badge().classList.contains("agents-badge--amber")).toBe(true);
  });

  it("says MCP when the URL is set and every source is server", () => {
    show("playing", true, ["server", "server", "server", "server"]);
    expect(badge().textContent).toBe("Agents: MCP");
    expect(badge().classList.contains("agents-badge--green")).toBe(true);
    expect(badge().getAttribute("aria-label")).toContain("Agents: MCP");
  });

  it("sits outside #live-region", () => {
    expect(badge().closest("#live-region")).toBeNull();
    expect(badge().hasAttribute("role")).toBe(false);
  });
});
