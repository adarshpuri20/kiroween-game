// HUD layer for the introduction prompts (characters-feel-world task 2.7, Requirement 20). DOM edge code: listens for the
// "intro-prompt" CustomEvent the renderer dispatches and shows the name and tagline in the fixed #intro-prompt box
// (position and size are in styles.css and `introPromptRect`, so it stays clear of the HUD rows, the announcer banner
// and the face cards). Must not import render3d/ (entry bundle), so the event name and detail type are mirrored here and
// a test checks they match. Reduce_Motion: the box appears and disappears with no fade (the transition is switched off).
// Reads nothing from the sim. No console call.
import type { MonsterName } from "../../../planner/monster-types";
import { palette } from "../../render/palette";

export const INTRO_PROMPT_EVENT = "intro-prompt";
/** Mirror of `INTRO_PROMPT_HIDE_EVENT` in render3d/castle/intro-prompt.ts. */
export const INTRO_PROMPT_HIDE_EVENT = "intro-prompt-hide";
/** Wall-clock margin added to the prompt duration for the safety timer. */
const SAFETY_MS = 8000;

/** Mirror of `IntroPromptEvent` in render3d/castle/intro-prompt.ts. */
export type IntroPromptDetail = {
  monster: MonsterName;
  name: string;
  tagline: string | null;
  fullDisplay: boolean;
  durationMs: number;
};

type TextEl = { textContent: string | null; hidden?: boolean | string };
type BoxEl = {
  hidden: boolean | string;
  dataset: Record<string, string | undefined>;
  style: { borderColor: string; transition: string };
  classList: { toggle(name: string, on: boolean): unknown };
};
type Source = {
  addEventListener(type: string, l: (e: Event) => void): void;
  removeEventListener(type: string, l: (e: Event) => void): void;
};

export type IntroPromptDeps = {
  box: BoxEl | null;
  nameEl: TextEl | null;
  taglineEl: TextEl | null;
  source: Source | null;
  reduceMotion: () => boolean;
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (h: unknown) => void;
};

/** Binds the layer. Returns a stop function that also hides the prompt. */
export function bindIntroPrompt(deps: IntroPromptDeps): () => void {
  const { box, nameEl, taglineEl, source } = deps;
  if (!box || !nameEl || !taglineEl || !source) return () => undefined;
  const setTimer = deps.setTimer ?? ((fn, ms) => setTimeout(fn, ms));
  const clearTimer = deps.clearTimer ?? ((h) => clearTimeout(h as ReturnType<typeof setTimeout>));
  let timer: unknown = null;

  const hide = (): void => {
    if (timer !== null) clearTimer(timer);
    timer = null;
    box.dataset.state = "hidden";
    box.hidden = true;
  };
  hide();

  const onPrompt = (e: Event): void => {
    const d = (e as CustomEvent<IntroPromptDetail | undefined>).detail;
    if (!d || typeof d.name !== "string") return;
    if (timer !== null) clearTimer(timer);
    const still = deps.reduceMotion();
    box.classList.toggle("reduce-motion", still);
    box.style.transition = still ? "none" : "";
    nameEl.textContent = d.name;
    taglineEl.textContent = d.tagline ?? "";
    taglineEl.hidden = d.tagline === null;
    box.style.borderColor = palette[d.monster] ?? palette.pumpkin;
    box.dataset.monster = d.monster;
    box.dataset.full = d.fullDisplay ? "true" : "false";
    box.hidden = false;
    box.dataset.state = "shown";
    // The renderer ends the prompt in render time (INTRO_PROMPT_HIDE_EVENT). This wall-clock timer is only a safety
    // net for when no frame arrives any more (the round was left); it is longer than the prompt so a slow frame rate
    // never cuts the prompt short.
    timer = setTimer(hide, Math.max(0, d.durationMs) + SAFETY_MS);
  };

  source.addEventListener(INTRO_PROMPT_EVENT, onPrompt);
  source.addEventListener(INTRO_PROMPT_HIDE_EVENT, hide);
  return () => {
    source.removeEventListener(INTRO_PROMPT_EVENT, onPrompt);
    source.removeEventListener(INTRO_PROMPT_HIDE_EVENT, hide);
    hide();
  };
}
