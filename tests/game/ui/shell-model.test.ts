import { describe, expect, it } from "vitest";
import { neighbourhoodId } from "../../../maze";
import type { StageEntry } from "../../../game/stages";
import { shellModel } from "../../../game/ui/shell-model";
import type { AppState } from "../../../game/ui/shell-model";
import type { GameState } from "../../../game/sim/state";

const bbox = { south: 32.7, west: -117.17, north: 32.72, east: -117.15 };
const presetText = (name: string) => JSON.stringify({ shortName: name, bbox, elements: [] });
const entry = (name: string, label: string): StageEntry => ({
  displayName: label,
  loadPresetText: () => presetText(name),
});
const registry = [entry("alpha", "Alpha Town"), entry("beta", "Beta Town")];
const alphaId = neighbourhoodId("alpha", bbox);
const betaId = neighbourhoodId("beta", bbox);

const simAt = (screen: GameState["screen"]) => ({ screen }) as unknown as GameState;
const startState = (over: Partial<AppState> = {}): AppState => ({
  screen: "start",
  selectedStageId: alphaId,
  startError: null,
  sim: null,
  ...over,
});
const running = (screen: GameState["screen"]): AppState => ({
  screen: "running",
  selectedStageId: alphaId,
  startError: null,
  sim: simAt(screen),
});

describe("shellModel", () => {
  it("start screen shows picker and Play, and focuses Play", () => {
    const m = shellModel(startState(), { registry });
    expect(m.visibleControls).toEqual(expect.arrayContaining(["stagePicker", "play"]));
    expect(m.visibleControls).not.toContain("playAgain");
    expect(m.focusTarget).toBe("play");
    expect(m.errorMessage).toBe("");
    expect(m.liveMessage).toBe("");
  });

  it("option list comes only from the registry, first entry preselected", () => {
    const m = shellModel(startState({ selectedStageId: "" }), { registry });
    expect(m.options.map((o) => o.label)).toEqual(["Alpha Town", "Beta Town"]);
    expect(m.options.map((o) => o.id)).toEqual([alphaId, betaId]);
    expect(m.options.map((o) => o.selected)).toEqual([true, false]);
  });

  it("honours a selected Stage that is in the registry", () => {
    const m = shellModel(startState({ selectedStageId: betaId }), { registry });
    expect(m.options.map((o) => o.selected)).toEqual([false, true]);
  });

  it("build failure shows the message and stays on start", () => {
    const m = shellModel(startState({ startError: "Could not build the maze: the map data is missing" }), {
      registry,
    });
    expect(m.errorMessage).toBe("Could not build the maze: the map data is missing");
    expect(m.visibleControls).toContain("errorArea");
    expect(m.visibleControls).toContain("play");
    expect(m.focusTarget).toBe("play");
  });

  it("shows the high score of the selected Stage", () => {
    const scores: Record<string, number> = { [alphaId]: 120, [betaId]: 900 };
    const highScoreOf = (id: string) => scores[id] ?? 0;
    expect(shellModel(startState(), { registry, highScoreOf }).highScoreLine).toBe("High score: 120");
    expect(shellModel(startState({ selectedStageId: betaId }), { registry, highScoreOf }).highScoreLine).toBe(
      "High score: 900",
    );
    expect(shellModel(startState(), { registry }).highScoreLine).toBe("High score: 0");
  });

  it("game over focuses Play again, offers Change neighbourhood and announces", () => {
    const m = shellModel(running("gameOver"), { registry });
    expect(m.visibleControls).toEqual(["playAgain", "changeNeighbourhood"]);
    expect(m.focusTarget).toBe("playAgain");
    expect(m.liveMessage).toBe("Game over");
  });

  it("stage cleared announces and shows no controls", () => {
    const m = shellModel(running("stageCleared"), { registry });
    expect(m.liveMessage).toBe("Stage cleared");
    expect(m.visibleControls).toEqual([]);
    expect(m.focusTarget).toBeNull();
  });

  it.each(["countdown", "playing", "paused"] as const)("%s has no controls, focus or message", (s) => {
    const m = shellModel(running(s), { registry });
    expect(m.visibleControls).toEqual([]);
    expect(m.focusTarget).toBeNull();
    expect(m.liveMessage).toBe("");
  });
});
