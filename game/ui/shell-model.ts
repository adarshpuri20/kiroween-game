// Pure model of the HTML shell: which controls show, where focus goes and what the
// live region and error area say. The edge (shell.ts) applies it. No DOM, no I/O.

import { DEFEAT_BANNER_TEXT, NEW_HIGH_SCORE_TEXT } from "../messages";
import { resolveStage, STAGE_REGISTRY } from "../stages";
import type { StageEntry } from "../stages";
import type { GameState } from "../sim/state";

export type AppState = {
  screen: "start" | "running";
  selectedStageId: string;
  startError: string | null;
  sim: GameState | null;
};

export type ControlId =
  | "stagePicker"
  | "play"
  | "playAgain"
  | "changeNeighbourhood"
  | "highScoreLine"
  | "errorArea";

export type StageOption = { id: string; label: string; selected: boolean };

export type ShellDeps = {
  registry?: readonly StageEntry[];
  /** Stored high score of a Stage; defaults to 0. */
  highScoreOf?: (stageId: string) => number;
};

export type PanelModel = {
  visible: boolean;
  title: string;
  resultLines: readonly string[];
};

const HIDDEN_PANEL: PanelModel = { visible: false, title: "", resultLines: [] };
const START_TITLE = "Woody's Maze Chase";

export type ShellModel = {
  panel: PanelModel;
  visibleControls: readonly ControlId[];
  focusTarget: ControlId | null;
  liveMessage: string;
  errorMessage: string;
  options: readonly StageOption[];
  highScoreLine: string;
  /** The Agents badge shows only while the Screen is `playing` or `paused`. */
  badgeVisible: boolean;
};

/** Options come from the registry only. A Stage that cannot be resolved keeps a positional id. */
export function stageOptions(
  registry: readonly StageEntry[],
  selectedStageId: string,
): StageOption[] {
  const raw = registry.map((entry, i) => {
    const resolved = resolveStage(entry);
    return { id: resolved.ok ? resolved.value.stageId : `stage-${i}`, label: entry.displayName };
  });
  const hasSelected = raw.some((o) => o.id === selectedStageId);
  return raw.map((o, i) => ({ ...o, selected: hasSelected ? o.id === selectedStageId : i === 0 }));
}

export function shellModel(appState: AppState, deps: ShellDeps = {}): ShellModel {
  const registry = deps.registry ?? STAGE_REGISTRY;
  const options = stageOptions(registry, appState.selectedStageId);
  const selected = options.find((o) => o.selected);
  const score = selected && deps.highScoreOf ? deps.highScoreOf(selected.id) : 0;
  const highScoreLine = selected ? `High score: ${score}` : "";
  const simScreen = appState.screen === "running" ? appState.sim?.screen : undefined;
  const badgeVisible = simScreen === "playing" || simScreen === "paused";

  if (appState.screen === "start") {
    const errorMessage = appState.startError ?? "";
    return {
      panel: { visible: true, title: START_TITLE, resultLines: [] },
      visibleControls: [
        "stagePicker",
        "play",
        ...(selected ? (["highScoreLine"] as const) : []),
        ...(errorMessage !== "" ? (["errorArea"] as const) : []),
      ],
      focusTarget: "play",
      liveMessage: "",
      errorMessage,
      options,
      highScoreLine,
      badgeVisible,
    };
  }

  const screen = appState.sim?.screen ?? null;
  const sim = appState.sim;
  if (screen === "gameOver" && sim) {
    const lines = [`Final score ${sim.score}`, `High score ${Math.max(sim.highScore, sim.score)}`];
    if (sim.score > sim.highScoreAtStart) lines.push(NEW_HIGH_SCORE_TEXT);
    return {
      panel: { visible: true, title: DEFEAT_BANNER_TEXT, resultLines: lines },
      visibleControls: ["playAgain", "changeNeighbourhood"],
      focusTarget: "playAgain",
      liveMessage: "Game over",
      errorMessage: "",
      options,
      highScoreLine,
      badgeVisible,
    };
  }
  if (screen === "stageCleared" && sim) {
    return {
      panel: {
        visible: true,
        title: "Stage cleared!",
        resultLines: [`Score ${sim.score}`, selected ? selected.label : ""].filter((l) => l !== ""),
      },
      visibleControls: [],
      focusTarget: null,
      liveMessage: "Stage cleared",
      errorMessage: "",
      options,
      highScoreLine,
      badgeVisible,
    };
  }
  return {
    panel: HIDDEN_PANEL,
    visibleControls: [],
    focusTarget: null,
    liveMessage: screen === "stageCleared" ? "Stage cleared" : "",
    errorMessage: "",
    options,
    highScoreLine,
    badgeVisible,
  };
}
