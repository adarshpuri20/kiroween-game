// Pure model of the HTML shell: which controls show, where focus goes and what the
// live region and error area say. The edge (shell.ts) applies it. No DOM, no I/O.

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

export type ShellModel = {
  visibleControls: readonly ControlId[];
  focusTarget: ControlId | null;
  liveMessage: string;
  errorMessage: string;
  options: readonly StageOption[];
  highScoreLine: string;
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

  if (appState.screen === "start") {
    const errorMessage = appState.startError ?? "";
    return {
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
    };
  }

  const screen = appState.sim?.screen ?? null;
  if (screen === "gameOver") {
    return {
      visibleControls: ["playAgain", "changeNeighbourhood"],
      focusTarget: "playAgain",
      liveMessage: "Game over",
      errorMessage: "",
      options,
      highScoreLine,
    };
  }
  return {
    visibleControls: [],
    focusTarget: null,
    liveMessage: screen === "stageCleared" ? "Stage cleared" : "",
    errorMessage: "",
    options,
    highScoreLine,
  };
}
