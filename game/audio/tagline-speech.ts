// Speaks the tagline of each introduction prompt (characters-feel-world task 2.7, Requirement 20.5) through the
// announcer function from `createAnnouncer`, which already does nothing when the announcer toggle is off and uses a voice
// only when sound is on and unmuted. Listens to the same "intro-prompt" CustomEvent as the HUD box. Name-only prompts
// have no tagline and say nothing. Never throws.
import { INTRO_PROMPT_EVENT, type IntroPromptDetail } from "../ui/intro-prompt/intro-prompt-layer";

type Source = {
  addEventListener(type: string, l: (e: Event) => void): void;
  removeEventListener(type: string, l: (e: Event) => void): void;
};

export function bindTaglineSpeech(source: Source | null, announce: (line: string) => void): () => void {
  if (!source) return () => undefined;
  const onPrompt = (e: Event): void => {
    const d = (e as CustomEvent<IntroPromptDetail | undefined>).detail;
    if (!d || typeof d.tagline !== "string" || d.tagline === "") return;
    try {
      announce(d.tagline);
    } catch {
      // a failed voice must not break the game
    }
  };
  source.addEventListener(INTRO_PROMPT_EVENT, onPrompt);
  return () => source.removeEventListener(INTRO_PROMPT_EVENT, onPrompt);
}
