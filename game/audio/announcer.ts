// Announcer (characters-feel-world S.4, Requirement 7.7 to 7.11). Calls the big moments in a low, grainy voice made in
// code: speechSynthesis at low pitch plus a WebAudio crackle (through the engine, so mute and volume apply). Without
// a voice (sound off, no speechSynthesis, no gesture yet) the line goes out as an "announcer-line" CustomEvent that the
// HUD banner shows. Renderer-side only: it reads sim transitions and never changes gameplay.
import type { Effect, GameState } from "../sim/state";
import type { SoundOutput } from "./audio-engine";

export const ANNOUNCER_LINES = {
  caught: "Woody has fallen.",
  lastLife: "Last life.",
  gameOver: "The hunt is over.",
  stageClear: "The maze is clear.",
  eatMonster: "He turned the tide.",
} as const;
export type AnnouncerLine = (typeof ANNOUNCER_LINES)[keyof typeof ANNOUNCER_LINES];

export const ANNOUNCER_EVENT = "announcer-line";
export const VOICE_PITCH = 0.6;
export const VOICE_RATE = 0.85;
/** Crackle level under the voice: -12 dB is 10^(-12/20), about 0.25. */
export const CRACKLE_LEVEL = 0.25;

/** The line for one tick, or null. Pure. Several moments in one tick: the first in this order wins. */
export function announcerLineFor(prev: GameState, next: GameState, effects: readonly Effect[]): AnnouncerLine | null {
  if (next.screen !== prev.screen) {
    if (next.screen === "deathBeat") return next.lives === 1 ? ANNOUNCER_LINES.lastLife : ANNOUNCER_LINES.caught;
    if (next.screen === "gameOver") return ANNOUNCER_LINES.gameOver;
    if (next.screen === "stageCleared") return ANNOUNCER_LINES.stageClear;
  }
  for (const e of effects) if (e.kind === "catch") return ANNOUNCER_LINES.eatMonster;
  return null;
}

type UtteranceLike = { pitch: number; rate: number; volume: number };
export type SpeechEnv = {
  /** Undefined when the browser has no speech synthesis. */
  synth?: { speak(u: unknown): void; cancel(): void } | undefined;
  makeUtterance?: ((text: string) => UtteranceLike) | undefined;
  /** Receives the "announcer-line" CustomEvent. Null: nowhere to send it. */
  target: Pick<EventTarget, "dispatchEvent"> | null;
};

export function browserSpeechEnv(g: Record<string, unknown> = globalThis as Record<string, unknown>): SpeechEnv {
  const Utterance = g["SpeechSynthesisUtterance"] as (new (text: string) => UtteranceLike) | undefined;
  const synth = g["speechSynthesis"] as SpeechEnv["synth"];
  const canDispatch = typeof g["dispatchEvent"] === "function";
  return {
    synth,
    makeUtterance: Utterance ? (text) => new Utterance(text) : undefined,
    target: canDispatch ? (g as unknown as EventTarget) : null,
  };
}

/**
 * Says the line. `enabled` is "a voice may be used": the caller passes false when the announcer is wanted but sound is
 * off. A voice needs `enabled`, an unmuted engine, a first user gesture and speechSynthesis; otherwise the banner
 * event is dispatched and no speech API is touched. Never throws.
 */
export function speak(line: string, engine: SoundOutput, enabled: boolean, speech: SpeechEnv = browserSpeechEnv()): void {
  const canSpeak =
    enabled && !engine.isMuted() && engine.isUnlocked?.() === true && !!speech.synth && !!speech.makeUtterance;
  if (canSpeak) {
    try {
      const u = speech.makeUtterance!(line) as UtteranceLike & { text?: string };
      u.pitch = VOICE_PITCH;
      u.rate = VOICE_RATE;
      u.volume = engine.getVolume();
      speech.synth!.cancel();
      engine.play("announcerCrackle", CRACKLE_LEVEL);
      speech.synth!.speak(u);
      return;
    } catch {
      // Fall through to the banner.
    }
  }
  try {
    speech.target?.dispatchEvent(new CustomEvent(ANNOUNCER_EVENT, { detail: line }));
  } catch {
    // No banner is better than an error.
  }
}

export type AnnouncerSettingLike = { isOn(): boolean };

/** The function the sound adapter calls with each line: nothing at all when the announcer setting is off. */
export function createAnnouncer(deps: {
  settings: AnnouncerSettingLike;
  engine: SoundOutput;
  env?: SpeechEnv;
}): (line: string) => void {
  return (line) => {
    if (!deps.settings.isOn()) return;
    speak(line, deps.engine, !deps.engine.isMuted(), deps.env);
  };
}
