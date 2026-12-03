/** "Show turn hints" setting (play-feel 4.6): key-caps at the junction ahead. On by default. Never throws and never logs. */
import type { DocumentLike } from '../ui/shell';
import type { KeyValueStorage } from '../storage/high-score-store';

export const TURN_HINTS_KEY = 'woody.turnHints';
export const TURN_HINTS_CHECKBOX_ID = 'turn-hints';

export type TurnHintsSetting = {
  get(): boolean;
  /** Updates memory first, then tries to persist. */
  set(on: boolean): void;
};

export function createTurnHints(deps: { getStorage: () => KeyValueStorage }): TurnHintsSetting {
  let value = true;
  try {
    const raw = deps.getStorage().getItem(TURN_HINTS_KEY);
    if (raw === 'off') value = false;
  } catch {
    // Default stays on.
  }
  return {
    get: () => value,
    set(on: boolean): void {
      value = on;
      try {
        deps.getStorage().setItem(TURN_HINTS_KEY, on ? 'on' : 'off');
      } catch {
        // Keep the in-memory value for the session.
      }
    },
  };
}

/** Shows the setting in the start-panel checkbox and saves a change. */
export function bindTurnHints(doc: DocumentLike, setting: TurnHintsSetting): void {
  const checkbox = doc.getElementById(TURN_HINTS_CHECKBOX_ID);
  if (!checkbox) return;
  checkbox.checked = setting.get();
  checkbox.addEventListener('change', () => setting.set(checkbox.checked === true));
}
