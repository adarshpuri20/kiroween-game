/** Announcer on/off, saved in the browser. ON by default: with sound off (the default) the line still shows as a HUD
 * banner, so the player gets the callout without any audio. Never throws and never logs. */
import type { KeyValueStorage } from "../storage/high-score-store";

export const ANNOUNCER_ON_KEY = "woody.announcer";

export type AnnouncerSettings = {
  isOn(): boolean;
  setOn(on: boolean): void;
  subscribe(listener: () => void): () => void;
};

export function createAnnouncerSettings(deps: { getStorage: () => KeyValueStorage }): AnnouncerSettings {
  let saved: string | null = null;
  try {
    saved = deps.getStorage().getItem(ANNOUNCER_ON_KEY);
  } catch {
    saved = null;
  }
  let on = saved !== "false";
  const listeners = new Set<() => void>();
  return {
    isOn: () => on,
    setOn(next) {
      on = next;
      try {
        deps.getStorage().setItem(ANNOUNCER_ON_KEY, String(next));
      } catch {
        // Keep the in-memory value for the session.
      }
      for (const l of [...listeners]) {
        try {
          l();
        } catch {
          // A failing listener must not affect the setting.
        }
      }
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
