// Release watcher for the introduction prompts (characters-feel-world task 2.7, Requirement 20.1). Renderer side: it
// reads Game_State, never writes it, and dispatches one CustomEvent per monster when `released` first turns true after
// a countdown (the landing moment of the leap, since the leap ends on the release tick). A monster released again after a
// frightened catch does not prompt again. No clock, no Math.random.
import type { GameConfig } from "../../config";
import type { GameState } from "../../sim/state";
import { MONSTER_ORDER } from "../../../planner/monster-types";
import { INTRO_PROMPT_EVENT, INTRO_PROMPT_HIDE_EVENT, introPromptEvent, type IntroPromptEvent } from "./intro-prompt";

export type IntroTracker = {
  /** `released` per monster in the previous frame; null before the first frame. */
  prev: boolean[] | null;
  /** The monster has been introduced since the last countdown (a round or a life starts at a countdown). */
  introduced: boolean[];
  /** Receives each prompt. Tests may replace it. */
  dispatch: (e: IntroPromptEvent) => void;
  /** Called when the shown prompt has lived its duration in render time (sim ticks), or the clock went backwards. */
  hide: () => void;
  /** Render time (`state.tick + alpha`) at which the shown prompt ends; -1 when none is shown. */
  until: number;
  /** Render time at which the shown prompt started. */
  since: number;
};

/** Hides the page's prompt box. Never throws. */
export function pageHide(): void {
  const g = globalThis as { dispatchEvent?: (ev: Event) => boolean };
  try {
    if (typeof g.dispatchEvent === "function" && typeof Event === "function") g.dispatchEvent(new Event(INTRO_PROMPT_HIDE_EVENT));
  } catch {
    // nothing to hide
  }
}

/** Sends the event to the page (`window`); nowhere to send it (no DOM): nothing. Never throws. */
export function pageDispatch(e: IntroPromptEvent): void {
  const g = globalThis as { dispatchEvent?: (ev: Event) => boolean };
  try {
    if (typeof g.dispatchEvent === "function" && typeof CustomEvent === "function") {
      g.dispatchEvent(new CustomEvent(INTRO_PROMPT_EVENT, { detail: e }));
    }
  } catch {
    // no prompt is better than an error
  }
}

export function createIntroTracker(
  dispatch: (e: IntroPromptEvent) => void = pageDispatch, hide: () => void = pageHide,
): IntroTracker {
  return { prev: null, introduced: [false, false, false, false], dispatch, hide, until: -1, since: 0 };
}

/** Life (from 1) of the round: lives lost so far plus one. */
export function lifeNumber(state: GameState, config: GameConfig): number {
  return Math.max(1, config.lives - state.lives + 1);
}

/**
 * Call once per drawn frame. Dispatches for each monster whose `released` flag went false to true and that has not been
 * introduced since the last countdown. `stage` is 1: the game has one stage per round (a stage is a neighbourhood).
 * Reduce_Motion does not change which prompts fire; the HUD layer shows them still.
 */
export function trackIntroReleases(
  t: IntroTracker, state: GameState, config: GameConfig, stage = 1, ct: number = state.tick,
): void {
  // The prompt lives in render time, like every other clock of the round: a slow frame (the loop clamps one frame to
  // 250 ms) must not shorten it. A clock that went backwards (new round) also ends it.
  if (t.until >= 0 && (ct >= t.until || ct < t.since)) {
    t.until = -1;
    t.hide();
  }
  if (state.screen === "countdown") t.introduced.fill(false);
  const prev = t.prev;
  const flags = state.monsters.map((m) => m.released);
  t.prev = flags;
  if (prev === null) return;
  for (let i = 0; i < flags.length; i++) {
    if (!flags[i] || prev[i] === true || t.introduced[i]) continue;
    t.introduced[i] = true;
    const name = MONSTER_ORDER[i];
    const e = name === undefined ? null : introPromptEvent(name, lifeNumber(state, config), stage);
    if (e === null) continue;
    t.since = ct;
    t.until = ct + (e.durationMs * config.tickRate) / 1000;
    t.dispatch(e);
  }
}
