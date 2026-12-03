/** Shared Steering_Mode setting ("woody" or "screen"). Never throws and never logs. */
import type { DocumentLike } from '../ui/shell';
import type { KeyValueStorage } from '../storage/high-score-store';
import type { GameConfig } from '../config';

/** v2 (play-feel 2.1): everyone starts on screen steering once; the old `woody.steering` value is ignored. */
export const STEERING_KEY = 'woody.steering.v2';
export const STEERING_CHECKBOX_ID = 'steering-woody';

export type SteeringMode = GameConfig['steering'];

export type Steering = {
  get(): SteeringMode;
  /** Updates memory first, then tries to persist. */
  set(value: SteeringMode): void;
  subscribe(listener: (value: SteeringMode) => void): () => void;
};

export type SteeringDeps = {
  getStorage: () => KeyValueStorage;
};

function readSaved(getStorage: () => KeyValueStorage): SteeringMode | null {
  try {
    const raw = getStorage().getItem(STEERING_KEY);
    if (raw === 'woody' || raw === 'screen') return raw;
    return null;
  } catch {
    return null;
  }
}

export function createSteering(deps: SteeringDeps): Steering {
  let value: SteeringMode = readSaved(deps.getStorage) ?? 'screen';
  const listeners = new Set<(value: SteeringMode) => void>();

  return {
    get(): SteeringMode {
      return value;
    },
    set(next: SteeringMode): void {
      value = next;
      try {
        deps.getStorage().setItem(STEERING_KEY, next);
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
    subscribe(listener: (value: SteeringMode) => void): () => void {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

/** Keeps the start-panel checkbox and the setting in sync. Returns unsubscribe. */
export function bindSteering(doc: DocumentLike, steering: Steering): () => void {
  const checkbox = doc.getElementById(STEERING_CHECKBOX_ID);
  if (checkbox) {
    checkbox.checked = steering.get() === 'woody';
    checkbox.addEventListener('change', () => {
      steering.set(checkbox.checked === true ? 'woody' : 'screen');
    });
  }
  return steering.subscribe((mode) => {
    const on = mode === 'woody';
    if (checkbox && checkbox.checked !== on) checkbox.checked = on;
  });
}
