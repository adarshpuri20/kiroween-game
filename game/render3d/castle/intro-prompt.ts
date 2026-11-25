// Introduction prompts (characters-feel-world task 2.7, Requirement 20). Pure data and one pure function: which prompt a
// monster gets when it first leaves the castle. The renderer dispatches the event (intro-release.ts); a HUD layer in
// game/ui/intro-prompt/ shows it. The taglines are original wording. No sim read, no clock, no Math.random.
import type { MonsterName } from "../../../planner/monster-types";

/** Name of the CustomEvent the renderer dispatches (mirrored in the HUD layer, which must not import render3d/). */
export const INTRO_PROMPT_EVENT = "intro-prompt";

/** Name of the event that ends the shown prompt (sent when its duration has passed in render time). */
export const INTRO_PROMPT_HIDE_EVENT = "intro-prompt-hide";

/** Display time of the full prompt (name and tagline), first life of the first stage. Under the 2 s release interval. */
export const INTRO_FULL_MS = 1800;
/** Display time of the name-only prompt (later lives, stage 2). */
export const INTRO_NAME_MS = 1000;
/** Stages after this one get no prompt at all. */
export const INTRO_LAST_STAGE = 2;

export const MONSTER_DISPLAY_NAMES: Readonly<Record<MonsterName, string>> = {
  wolfy: "Wolfy",
  drac: "Drac",
  mummie: "Mummie",
  franky: "Franky",
};

export const MONSTER_TAGLINES: Readonly<Record<MonsterName, string>> = {
  wolfy: "The hunger never sleeps.",
  drac: "He comes for the warmth in your veins.",
  mummie: "She counts your steps.",
  franky: "Built from the best parts.",
};

export type IntroPromptEvent = {
  monster: MonsterName;
  name: string;
  /** The tagline; null for a name-only prompt. */
  tagline: string | null;
  /** True on the first life of the first stage only. */
  fullDisplay: boolean;
  durationMs: number;
};

/**
 * The prompt for monster `name` on life `life` of stage `stage` (both counted from 1).
 * Full (name and tagline) on life 1 of stage 1; name only on a later life or on stage 2; null after stage 2.
 */
export function introPromptEvent(name: MonsterName, life: number, stage: number): IntroPromptEvent | null {
  if (stage > INTRO_LAST_STAGE) return null;
  const full = life <= 1 && stage <= 1;
  return {
    monster: name,
    name: MONSTER_DISPLAY_NAMES[name],
    tagline: full ? MONSTER_TAGLINES[name] : null,
    fullDisplay: full,
    durationMs: full ? INTRO_FULL_MS : INTRO_NAME_MS,
  };
}
