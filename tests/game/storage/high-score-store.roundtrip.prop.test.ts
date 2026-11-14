import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { createHighScoreStore } from "../../../game/storage/high-score-store";
import { createFakeStorage } from "../../support/fake-storage";
import { propConfig } from "../../support/prop-config";

// Feature: game-loop, Property 23: High score round trip and independence
// **Validates: Requirements 2.2, 2.3, 2.6, 2.7, 18.8**

const idArb = fc.string({ minLength: 1, maxLength: 12 });
const scoreArb = fc.nat({ max: Number.MAX_SAFE_INTEGER });
const writesArb = fc.array(fc.tuple(idArb, scoreArb), { maxLength: 30 });

describe("Property 23: High score round trip and independence", () => {
  it("a reloaded store reads the last score written per ID, and unwritten IDs read 0", () => {
    fc.assert(
      fc.property(writesArb, idArb, (writes, probe) => {
        const fake = createFakeStorage();
        const store = createHighScoreStore(() => fake.access());
        const last = new Map<string, number>();
        for (const [id, score] of writes) {
          store.write(id, score);
          last.set(id, score);
        }
        const reloaded = createHighScoreStore(() => createFakeStorage(fake.data).access());
        for (const [id, score] of last) {
          expect(reloaded.read(id)).toBe(score);
        }
        if (!last.has(probe)) expect(reloaded.read(probe)).toBe(0);
      }),
      propConfig("high score round trip"),
    );
  });

  it("a write for one ID leaves every other ID's read unchanged", () => {
    fc.assert(
      fc.property(writesArb, idArb, scoreArb, (writes, target, score) => {
        const fake = createFakeStorage();
        const store = createHighScoreStore(() => fake.access());
        for (const [id, s] of writes) store.write(id, s);
        const ids = new Set(writes.map(([id]) => id));
        const before = new Map([...ids].map((id) => [id, store.read(id)] as const));
        store.write(target, score);
        for (const [id, value] of before) {
          if (id !== target) expect(store.read(id)).toBe(value);
        }
        expect(store.read(target)).toBe(score);
      }),
      propConfig("high score independence"),
    );
  });
});
