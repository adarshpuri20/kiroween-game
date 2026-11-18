/** Sound on/off and volume, saved in the browser. Sound is OFF by default. Never throws and never logs. */
import type { KeyValueStorage } from '../storage/high-score-store';
import { DEFAULT_VOLUME } from '../audio/audio-engine';

export const SOUND_ON_KEY = 'woody.sound';
export const SOUND_VOLUME_KEY = 'woody.volume';

export type SoundSettings = {
  isOn(): boolean;
  getVolume(): number;
  setOn(on: boolean): void;
  setVolume(volume: number): void;
  subscribe(listener: () => void): () => void;
};

function read(getStorage: () => KeyValueStorage, key: string): string | null {
  try {
    return getStorage().getItem(key);
  } catch {
    return null;
  }
}

function write(getStorage: () => KeyValueStorage, key: string, value: string): void {
  try {
    getStorage().setItem(key, value);
  } catch {
    // Keep the in-memory value for the session.
  }
}

const clamp01 = (n: number): number => (Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0);

export function createSoundSettings(deps: { getStorage: () => KeyValueStorage }): SoundSettings {
  let on = read(deps.getStorage, SOUND_ON_KEY) === 'true';
  const savedVolume = read(deps.getStorage, SOUND_VOLUME_KEY);
  const parsed = savedVolume === null || savedVolume.trim() === '' ? Number.NaN : Number(savedVolume);
  let volume = Number.isFinite(parsed) ? clamp01(parsed) : DEFAULT_VOLUME;
  const listeners = new Set<() => void>();
  const notify = (): void => {
    for (const l of [...listeners]) {
      try {
        l();
      } catch {
        // A failing listener must not affect the setting.
      }
    }
  };

  return {
    isOn: () => on,
    getVolume: () => volume,
    setOn(next) {
      on = next;
      write(deps.getStorage, SOUND_ON_KEY, String(next));
      notify();
    },
    setVolume(next) {
      volume = clamp01(next);
      write(deps.getStorage, SOUND_VOLUME_KEY, String(volume));
      notify();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
