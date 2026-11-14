/** Per-neighbourhood high score in localStorage. Never throws and never logs. */

export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export type HighScoreStore = {
  read(neighbourhoodId: string): number;
  write(neighbourhoodId: string, score: number): void;
};

const KEY_PREFIX = 'woody:highscore:v1:';
const NON_NEGATIVE_INTEGER = /^(0|[1-9][0-9]*)$/;

function parseScore(raw: string | null): number {
  if (raw === null || !NON_NEGATIVE_INTEGER.test(raw)) return 0;
  const value = Number(raw);
  return Number.isSafeInteger(value) ? value : 0;
}

export function createHighScoreStore(getStorage: () => KeyValueStorage): HighScoreStore {
  const memory = new Map<string, number>();
  let failed = false;

  return {
    read(neighbourhoodId: string): number {
      if (failed) return memory.get(neighbourhoodId) ?? 0;
      try {
        const raw = getStorage().getItem(KEY_PREFIX + neighbourhoodId);
        return parseScore(raw);
      } catch {
        failed = true;
        return memory.get(neighbourhoodId) ?? 0;
      }
    },
    write(neighbourhoodId: string, score: number): void {
      memory.set(neighbourhoodId, score);
      if (failed) return;
      try {
        getStorage().setItem(KEY_PREFIX + neighbourhoodId, String(score));
      } catch {
        failed = true;
      }
    },
  };
}
