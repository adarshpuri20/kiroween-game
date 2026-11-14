import { describe, expect, it, vi } from 'vitest';
import { createHighScoreStore } from '../../../game/storage/high-score-store';
import { createFakeStorage } from '../../support/fake-storage';

const KEY = (id: string) => `woody:highscore:v1:${id}`;

function storeOf(fake = createFakeStorage()) {
  return { fake, store: createHighScoreStore(() => fake.access()) };
}

describe('high score store', () => {
  it('reads 0 when nothing is stored', () => {
    expect(storeOf().store.read('a')).toBe(0);
  });

  it('returns a written score after a simulated reload', () => {
    const { fake, store } = storeOf();
    store.write('a', 1230);
    expect(fake.data.get(KEY('a'))).toBe('1230');
    const reloaded = createHighScoreStore(() => createFakeStorage(fake.data));
    expect(reloaded.read('a')).toBe(1230);
  });

  it('keeps two neighbourhood IDs independent', () => {
    const { store } = storeOf();
    store.write('a', 10);
    store.write('b', 20);
    store.write('a', 30);
    expect(store.read('a')).toBe(30);
    expect(store.read('b')).toBe(20);
  });

  it('survives a failing read and serves memory afterwards', () => {
    const { fake, store } = storeOf();
    store.write('a', 5);
    fake.failGet = true;
    expect(store.read('a')).toBe(5);
    expect(store.read('other')).toBe(0);
    fake.failGet = false;
    fake.data.set(KEY('a'), '999');
    expect(store.read('a')).toBe(5);
  });

  it('keeps a score in memory when the write fails', () => {
    const { fake, store } = storeOf();
    fake.failSet = true;
    expect(() => store.write('a', 70)).not.toThrow();
    expect(store.read('a')).toBe(70);
    fake.failSet = false;
    store.write('a', 80);
    expect(store.read('a')).toBe(80);
    expect(fake.data.has(KEY('a'))).toBe(false);
  });

  it('handles unavailable localStorage without throwing', () => {
    const { fake, store } = storeOf();
    fake.failAccess = true;
    expect(store.read('a')).toBe(0);
    expect(() => store.write('a', 12)).not.toThrow();
    expect(store.read('a')).toBe(12);
  });

  it('writes nothing to the console on failure', () => {
    const spies = (['log', 'warn', 'error', 'info', 'debug'] as const).map((m) =>
      vi.spyOn(console, m).mockImplementation(() => undefined),
    );
    const { fake, store } = storeOf();
    fake.failAccess = true;
    store.read('a');
    store.write('a', 1);
    for (const spy of spies) {
      expect(spy).not.toHaveBeenCalled();
      spy.mockRestore();
    }
  });

  it.each(['', 'abc', '-5', '1.5', '01', '1e3', ' 7', '+3', '9007199254740993', '99999999999999999999'])(
    'reads junk value %j as 0',
    (junk) => {
      const { fake, store } = storeOf();
      fake.data.set(KEY('a'), junk);
      expect(store.read('a')).toBe(0);
    },
  );

  it('reads a valid stored 0 and a large safe integer', () => {
    const { fake, store } = storeOf();
    fake.data.set(KEY('a'), '0');
    fake.data.set(KEY('b'), '9007199254740991');
    expect(store.read('a')).toBe(0);
    expect(store.read('b')).toBe(9007199254740991);
  });
});
