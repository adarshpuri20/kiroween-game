import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { createHighScoreStore } from '../../../game/storage/high-score-store';
import { createFakeStorage } from '../../support/fake-storage';
import { propConfig } from '../../support/prop-config';

// Feature: game-loop, Property 24: High score store survives storage failure
// **Validates: Requirements 2.8, 2.9, 2.10, 2.11, 2.12, 18.8**

type Op =
  | { kind: 'read'; id: string }
  | { kind: 'write'; id: string; score: number };

const idArb = fc.constantFrom('a', 'b', 'gaslamp', 'x:1');
const opArb: fc.Arbitrary<Op> = fc.oneof(
  idArb.map((id): Op => ({ kind: 'read', id })),
  fc.tuple(idArb, fc.nat({ max: 1_000_000 })).map(([id, score]): Op => ({ kind: 'write', id, score })),
);

describe('Property 24: High score store survives storage failure', () => {
  it('never throws and reads the last value written, whichever way storage fails', () => {
    fc.assert(
      fc.property(
        fc.array(opArb, { maxLength: 40 }),
        fc.constantFrom('get', 'set', 'access', 'all'),
        fc.nat({ max: 40 }),
        (ops, mode, failAt) => {
          const storage = createFakeStorage();
          const store = createHighScoreStore(() => storage.access());
          const lastWritten = new Map<string, number>();

          ops.forEach((op, index) => {
            if (index === failAt) {
              storage.failGet = mode === 'get' || mode === 'all';
              storage.failSet = mode === 'set' || mode === 'all';
              storage.failAccess = mode === 'access' || mode === 'all';
            }
            if (op.kind === 'write') {
              expect(() => store.write(op.id, op.score)).not.toThrow();
              lastWritten.set(op.id, op.score);
            } else {
              let value = -1;
              expect(() => {
                value = store.read(op.id);
              }).not.toThrow();
              expect(value).toBe(lastWritten.get(op.id) ?? 0);
            }
          });

          // After the sequence, every id still reads its last written value.
          for (const id of ['a', 'b', 'gaslamp', 'x:1']) {
            expect(store.read(id)).toBe(lastWritten.get(id) ?? 0);
          }
        },
      ),
      propConfig('storage failure keeps last written value'),
    );
  });

  it('serves every id from memory after a failure, including scores written afterwards', () => {
    fc.assert(
      fc.property(
        fc.constantFrom('get', 'set', 'access'),
        fc.nat({ max: 1_000_000 }),
        fc.nat({ max: 1_000_000 }),
        (mode, before, after) => {
          const storage = createFakeStorage();
          const store = createHighScoreStore(() => storage.access());
          store.write('a', before);
          storage.failGet = mode === 'get';
          storage.failSet = mode === 'set';
          storage.failAccess = mode === 'access';
          store.write('b', after);
          expect(store.read('b')).toBe(after);
          expect(store.read('a')).toBe(before);
          expect(store.read('unknown')).toBe(0);
        },
      ),
      propConfig('post-failure memory reads'),
    );
  });

  it('reads 0 for any stored value that is not a non-negative integer', () => {
    const invalidArb = fc.oneof(
      fc.constantFrom('', ' ', '-1', '1.5', '1e3', 'abc', '01', '+5', '0x10', 'NaN', 'Infinity', '9'.repeat(30)),
      fc.string().filter((s) => !/^(0|[1-9][0-9]*)$/.test(s)),
    );
    fc.assert(
      fc.property(idArb, invalidArb, (id, raw) => {
        const storage = createFakeStorage();
        const store = createHighScoreStore(() => storage.access());
        store.write(id, 1);
        for (const key of [...storage.data.keys()]) storage.data.set(key, raw);
        expect(store.read(id)).toBe(0);
      }),
      propConfig('invalid stored values read 0'),
    );
  });
});
