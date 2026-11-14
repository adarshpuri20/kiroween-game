import type { KeyValueStorage } from '../../game/storage/high-score-store';

export type FakeStorage = KeyValueStorage & {
  /** Backing data. Share it between two stores to simulate a page reload. */
  readonly data: Map<string, string>;
  failGet: boolean;
  failSet: boolean;
  /** When true, `access()` throws, like a blocked `window.localStorage` getter. */
  failAccess: boolean;
  /** Use as `getStorage` for `createHighScoreStore`. */
  access(): KeyValueStorage;
};

export function createFakeStorage(data: Map<string, string> = new Map()): FakeStorage {
  const fake: FakeStorage = {
    data,
    failGet: false,
    failSet: false,
    failAccess: false,
    getItem(key: string): string | null {
      if (fake.failGet) throw new Error('getItem failed');
      return data.get(key) ?? null;
    },
    setItem(key: string, value: string): void {
      if (fake.failSet) throw new Error('setItem failed');
      data.set(key, value);
    },
    access(): KeyValueStorage {
      if (fake.failAccess) throw new Error('storage access denied');
      return fake;
    },
  };
  return fake;
}
