// characters-feel-world task 11.3 (Requirement 34.1 to 34.4, 34.6, 34.7, 34.13): face card trigger model.
// **Validates: Requirements 34.1, 34.2, 34.3, 34.4, 34.6, 34.7, 34.13**
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { MONSTER_ORDER } from "../../../../planner/monster-types";
import { hudRects } from "../../../../game/render/layout";
import type { FaceMonsterInput } from "../../../../game/ui/face-pop/face-pop-input";
import {
  DEFAULT_FACE_POP_CONFIG as CFG,
  EMPTY_FACE_POP,
  type FacePopInput,
  type FacePopPrev,
  type FacePopScreen,
  selectFaceCards,
} from "../../../../game/ui/face-pop/face-pop-model";

const VIEWPORT = { width: 1536, height: 864 };
const HUD = Object.values(hudRects(VIEWPORT));
const WOODY = { x: 740, y: 400, width: 50, height: 50 };

function mon(index: number, distCells: number, extra: Partial<FaceMonsterInput> = {}): FaceMonsterInput {
  return { index, name: MONSTER_ORDER[index]!, inDen: false, frightened: false, distCells, ...extra };
}

function input(
  tick: number,
  dists: readonly number[],
  opts: { screen?: FacePopScreen; catcher?: number | null; monsters?: FaceMonsterInput[] } = {},
): FacePopInput {
  return {
    tick,
    screen: opts.screen ?? "playing",
    monsters: opts.monsters ?? dists.map((d, i) => mon(i, d)),
    catcher: opts.catcher ?? null,
    layout: { viewport: VIEWPORT, woody: WOODY, hud: HUD },
  };
}

describe("selectFaceCards", () => {
  it("shows the nearest monster within N cells and ignores the far ones", () => {
    const r = selectFaceCards(input(0, [40, 3, 9, 30]), EMPTY_FACE_POP, CFG);
    expect(r.cards).toHaveLength(1);
    expect(r.cards[0]).toMatchObject({ monster: "drac", reason: "near", variant: "normal" });
  });

  it("enters at <= N and not at N + 0.01", () => {
    expect(selectFaceCards(input(0, [4]), EMPTY_FACE_POP, CFG).cards).toHaveLength(1);
    expect(selectFaceCards(input(0, [4.01]), EMPTY_FACE_POP, CFG).cards).toHaveLength(0);
  });

  it("hysteresis: stays to N + 1, leaves beyond it, and does not re-enter between N and N + 1", () => {
    let prev: FacePopPrev = selectFaceCards(input(0, [4]), EMPTY_FACE_POP, CFG).next;
    const tick = CFG.minShowTicks + 5; // past the minimum show time
    const stay = selectFaceCards(input(tick, [5]), prev, CFG);
    expect(stay.cards).toHaveLength(1);
    const gone = selectFaceCards(input(tick + 1, [5.01]), stay.next, CFG);
    expect(gone.cards).toHaveLength(0);
    prev = gone.next;
    expect(selectFaceCards(input(tick + 2, [4.5]), prev, CFG).cards).toHaveLength(0);
  });

  it("holds a card for the minimum show time even when the monster moves away", () => {
    const first = selectFaceCards(input(0, [4]), EMPTY_FACE_POP, CFG);
    const early = selectFaceCards(input(CFG.minShowTicks - 1, [20]), first.next, CFG);
    expect(early.cards).toHaveLength(1);
    const late = selectFaceCards(input(CFG.minShowTicks, [20]), early.next, CFG);
    expect(late.cards).toHaveLength(0);
  });

  it("catch: the catching monster's card shows through the death beat, even far or past the minimum time", () => {
    let prev = EMPTY_FACE_POP;
    for (let t = 0; t < 90; t += 10) {
      const r = selectFaceCards(input(t, [0.5, 30, 0.5, 30], { screen: "deathBeat", catcher: 2 }), prev, CFG);
      expect(r.cards).toHaveLength(1);
      expect(r.cards[0]).toMatchObject({ monster: "mummie", reason: "catch" });
      prev = r.next;
    }
    const after = selectFaceCards(input(100, [30, 30, 30, 30], { screen: "countdown" }), prev, CFG);
    expect(after.cards).toHaveLength(0);
  });

  it("catch outranks a nearer monster", () => {
    const r = selectFaceCards(input(0, [1, 1, 2, 2], { screen: "deathBeat", catcher: 3 }), EMPTY_FACE_POP, CFG);
    expect(r.cards.map((c) => c.monster)).toEqual(["franky"]);
  });

  it("frightened: a monster that turns frightened shows the frightened variant, even far away", () => {
    const calm = selectFaceCards(input(0, [30, 30, 30, 30]), EMPTY_FACE_POP, CFG);
    const monsters = [mon(0, 30), mon(1, 30), mon(2, 30, { frightened: true }), mon(3, 30)];
    const r = selectFaceCards(input(1, [], { monsters }), calm.next, CFG);
    expect(r.cards).toHaveLength(1);
    expect(r.cards[0]).toMatchObject({ monster: "mummie", reason: "frightened", variant: "frightened" });
    // Past the frightened show time and far away: gone.
    const late = selectFaceCards(input(1 + CFG.frightenedShowTicks, [], { monsters }), r.next, CFG);
    expect(late.cards).toHaveLength(0);
  });

  it("frightened outranks near", () => {
    const calm = selectFaceCards(input(0, [30, 30, 30, 30]), EMPTY_FACE_POP, CFG);
    const monsters = [mon(0, 1), mon(1, 2), mon(2, 3), mon(3, 20, { frightened: true })];
    const r = selectFaceCards(input(1, [], { monsters }), calm.next, CFG);
    expect(r.cards.map((c) => [c.monster, c.reason])).toEqual([
      ["franky", "frightened"],
      ["wolfy", "near"],
    ]);
  });

  it("keeps at most two cards and the nearest win", () => {
    const r = selectFaceCards(input(0, [3, 1, 4, 2]), EMPTY_FACE_POP, CFG);
    expect(r.cards.map((c) => c.monster)).toEqual(["drac", "franky"]);
  });

  it("breaks equal distances by the lower monster index", () => {
    const r = selectFaceCards(input(0, [3, 3, 3, 3]), EMPTY_FACE_POP, CFG);
    expect(r.cards.map((c) => c.monster)).toEqual(["wolfy", "drac"]);
  });

  it("a monster in the den gets no card, even at distance 0", () => {
    const monsters = MONSTER_ORDER.map((_, i) => mon(i, 0, { inDen: true }));
    expect(selectFaceCards(input(0, [], { monsters }), EMPTY_FACE_POP, CFG).cards).toHaveLength(0);
  });

  it("paused keeps the cards shown", () => {
    const first = selectFaceCards(input(0, [2]), EMPTY_FACE_POP, CFG);
    const paused = selectFaceCards(input(500, [40], { screen: "paused" }), first.next, CFG);
    expect(paused.cards).toEqual(first.cards);
  });

  it("property: from an empty state, distances in (N, N + 1] never show a card", () => {
    fc.assert(
      fc.property(fc.array(fc.double({ min: 4.001, max: 5, noNaN: true }), { minLength: 1, maxLength: 20 }), (ds) => {
        let prev: FacePopPrev = EMPTY_FACE_POP;
        ds.forEach((d, t) => {
          const r = selectFaceCards(input(t * 30, [d, 99, 99, 99]), prev, CFG);
          expect(r.cards).toHaveLength(0);
          prev = r.next;
        });
      }),
    );
  });

  it("property: at most two cards, no repeated monster, and the same input gives the same output", () => {
    const dist = fc.double({ min: 0, max: 12, noNaN: true });
    const arb = fc.record({
      tick: fc.integer({ min: 0, max: 5000 }),
      dists: fc.array(dist, { minLength: 4, maxLength: 4 }),
      fright: fc.array(fc.boolean(), { minLength: 4, maxLength: 4 }),
      den: fc.array(fc.boolean(), { minLength: 4, maxLength: 4 }),
    });
    fc.assert(
      fc.property(arb, arb, (a, b) => {
        const mk = (s: typeof a) =>
          input(s.tick, [], {
            monsters: s.dists.map((d, i) => mon(i, d, { frightened: s.fright[i]!, inDen: s.den[i]! })),
          });
        const first = selectFaceCards(mk(a), EMPTY_FACE_POP, CFG);
        const second = selectFaceCards(mk(b), first.next, CFG);
        expect(selectFaceCards(mk(b), first.next, CFG)).toEqual(second);
        for (const r of [first, second]) {
          expect(r.cards.length).toBeLessThanOrEqual(2);
          expect(new Set(r.cards.map((c) => c.monster)).size).toBe(r.cards.length);
        }
      }),
    );
  });
});
