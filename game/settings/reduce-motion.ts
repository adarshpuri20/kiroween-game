/** Shared Reduce_Motion setting. Never throws and never logs. */
import type { KeyValueStorage } from '../storage/high-score-store';

export const REDUCE_MOTION_KEY = 'woody.reduceMotion';

export type ReduceMotion = {
  get(): boolean;
  /** Updates memory first, then tries to persist. */
  set(value: boolean): void;
  subscribe(listener: (value: boolean) => void): () => void;
};

export type ReduceMotionDeps = {
  getStorage: () => KeyValueStorage;
  /** `matchMedia("(prefers-reduced-motion: reduce)").matches` in the browser. */
  prefersReduced: () => boolean;
};

function readSaved(getStorage: () => KeyValueStorage): boolean | null {
  try {
    const raw = getStorage().getItem(REDUCE_MOTION_KEY);
    if (raw === 'true') return true;
    if (raw === 'false') return false;
    return null;
  } catch {
    return null;
  }
}

function readPreference(prefersReduced: () => boolean): boolean {
  try {
    return prefersReduced() === true;
  } catch {
    return false;
  }
}

export function createReduceMotion(deps: ReduceMotionDeps): ReduceMotion {
  let value = readSaved(deps.getStorage) ?? readPreference(deps.prefersReduced);
  const listeners = new Set<(value: boolean) => void>();

  return {
    get(): boolean {
      return value;
    },
    set(next: boolean): void {
      value = next;
      try {
        deps.getStorage().setItem(REDUCE_MOTION_KEY, String(next));
      } catch {
        // Keep the in-memory value for the session.
      }
      for (const listener of [...listeners]) {
        try {
          listener(next);
        } catch {
          // A failing listener must not affect the setting or other listeners.
        }
      }
    },
    subscribe(listener: (value: boolean) => void): () => void {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
