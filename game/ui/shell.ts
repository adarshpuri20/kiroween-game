// Edge: applies the pure shell model to the real DOM. No game rules here.
// The DOM is reached through a minimal structural interface so tests can use a fake.

import type { BadgeView } from "../agents/badge-model";
import type { ControlId, ShellModel } from "./shell-model";

export interface ElementLike {
  hidden: boolean;
  textContent: string | null;
  className?: string;
  value?: string;
  /** Present on checkbox inputs. */
  checked?: boolean;
  /** Optional so test fakes stay small; the panel uses it for the loading spinner. */
  classList?: { toggle(name: string, force?: boolean): unknown };
  focus(): void;
  setAttribute(name: string, value: string): void;
  appendChild(child: ElementLike): unknown;
  addEventListener(type: string, listener: () => void): void;
}

export interface DocumentLike {
  /** The root element; receives the `reduce-motion` class. Optional so test fakes stay small. */
  documentElement?: { classList: { toggle(name: string, force?: boolean): unknown } };
  getElementById(id: string): ElementLike | null;
  createElement(tag: string): ElementLike;
}

export type ShellHandlers = {
  onPlay: () => void;
  onPlayAgain: () => void;
  onChangeNeighbourhood: () => void;
  onSelectStage: (stageId: string) => void;
  /** Pause panel buttons; wired in app.ts. */
  onResume?: () => void;
  onMainMenu?: () => void;
};

export type Shell = {
  apply(model: ShellModel): void;
  /** Sets the Agents badge text, tone class and accessible name; a no-op when nothing changed. */
  setBadge(view: BadgeView): void;
};

/** DOM ids of the elements this shell needs. */
export const SHELL_IDS = {
  canvas: "game",
  panel: "panel",
  panelTitle: "panel-title",
  resultLines: "result-lines",
  stagePickerGroup: "stage-picker-group",
  stageSelect: "stage-select",
  play: "play",
  playAgain: "play-again",
  changeNeighbourhood: "change-neighbourhood",
  resume: "resume",
  mainMenu: "main-menu",
  highScoreLine: "high-score-line",
  errorArea: "error-area",
  liveRegion: "live-region",
  badge: "agents-badge",
} as const;

/** Control ids that are shown or hidden, mapped to the element that carries `hidden`. */
const VISIBILITY_ID: Record<ControlId, string> = {
  stagePicker: SHELL_IDS.stagePickerGroup,
  play: SHELL_IDS.play,
  playAgain: SHELL_IDS.playAgain,
  changeNeighbourhood: SHELL_IDS.changeNeighbourhood,
  resume: SHELL_IDS.resume,
  mainMenu: SHELL_IDS.mainMenu,
  highScoreLine: SHELL_IDS.highScoreLine,
  errorArea: SHELL_IDS.errorArea,
};

/** Control ids that can take focus, mapped to the focusable element. */
const FOCUS_ID: Record<ControlId, string> = {
  ...VISIBILITY_ID,
  stagePicker: SHELL_IDS.stageSelect,
};

/** Looks up every element and wires the handlers. Returns null when the page lacks one. */
export function createShell(doc: DocumentLike, handlers: ShellHandlers): Shell | null {
  const get = (id: string): ElementLike | null => doc.getElementById(id);
  const canvas = get(SHELL_IDS.canvas);
  const select = get(SHELL_IDS.stageSelect);
  const live = get(SHELL_IDS.liveRegion);
  const error = get(SHELL_IDS.errorArea);
  const scoreLine = get(SHELL_IDS.highScoreLine);
  const panel = get(SHELL_IDS.panel);
  const panelTitle = get(SHELL_IDS.panelTitle);
  const resultLines = get(SHELL_IDS.resultLines);
  if (!canvas || !select || !live || !error || !scoreLine) return null;
  if (!panel || !panelTitle || !resultLines) return null;

  const visible = new Map<ControlId, ElementLike>();
  for (const id of Object.keys(VISIBILITY_ID) as ControlId[]) {
    const el = get(VISIBILITY_ID[id]);
    if (!el) return null;
    visible.set(id, el);
  }
  const focusable = new Map<ControlId, ElementLike>();
  for (const id of Object.keys(FOCUS_ID) as ControlId[]) {
    const el = get(FOCUS_ID[id]);
    if (!el) return null;
    focusable.set(id, el);
  }

  focusable.get("play")?.addEventListener("click", handlers.onPlay);
  focusable.get("playAgain")?.addEventListener("click", handlers.onPlayAgain);
  focusable.get("changeNeighbourhood")?.addEventListener("click", handlers.onChangeNeighbourhood);
  const { onResume, onMainMenu } = handlers;
  if (onResume) focusable.get("resume")?.addEventListener("click", onResume);
  if (onMainMenu) focusable.get("mainMenu")?.addEventListener("click", onMainMenu);
  select.addEventListener("change", () => {
    handlers.onSelectStage(select.value ?? "");
  });

  // Optional so pages and fakes without a badge still work.
  const badge = get(SHELL_IDS.badge);
  let renderedBadge = "";

  let renderedOptions = "";

  function renderOptions(model: ShellModel): void {
    const key = JSON.stringify(model.options);
    if (key === renderedOptions) return;
    renderedOptions = key;
    select!.textContent = "";
    for (const option of model.options) {
      const el = doc.createElement("option");
      el.value = option.id;
      el.textContent = option.label;
      if (option.selected) el.setAttribute("selected", "selected");
      select!.appendChild(el);
    }
  }

  let renderedLines = "";

  function renderResultLines(lines: readonly string[]): void {
    const key = JSON.stringify(lines);
    if (key === renderedLines) return;
    renderedLines = key;
    resultLines!.textContent = "";
    for (const line of lines) {
      const p = doc.createElement("p");
      p.textContent = line;
      resultLines!.appendChild(p);
    }
  }

  return {
    setBadge(view: BadgeView): void {
      if (!badge) return;
      const key = `${view.text}|${view.tone}|${view.label}`;
      if (key === renderedBadge) return;
      renderedBadge = key;
      badge.textContent = view.text;
      badge.className = `agents-badge agents-badge--${view.tone}`;
      badge.setAttribute("aria-label", view.label);
    },
    apply(model: ShellModel): void {
      if (badge) badge.hidden = !model.badgeVisible;
      renderOptions(model);
      panel.hidden = !model.panel.visible;
      panel.classList?.toggle("is-loading", model.panel.loading === true);
      panelTitle.textContent = model.panel.title;
      renderResultLines(model.panel.resultLines);
      const selected = model.options.find((o) => o.selected);
      if (selected) select.value = selected.id;
      canvas.setAttribute(
        "aria-label",
        selected ? `Maze game board, Stage ${selected.label}` : "Maze game board",
      );

      const shown = new Set<ControlId>(model.visibleControls);
      for (const [id, el] of visible) el.hidden = !shown.has(id);

      scoreLine.textContent = model.highScoreLine;
      error.textContent = model.errorMessage;
      live.textContent = model.liveMessage;

      if (model.focusTarget !== null) focusable.get(model.focusTarget)?.focus();
    },
  };
}
