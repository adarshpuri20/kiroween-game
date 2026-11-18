// characters-feel-world task 11.3 (Requirement 34.8): face card placement never covers Woody, the score, the lives
// or the other card, at both test viewports.
// **Validates: Requirements 34.8, 34.13**
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { MONSTER_ORDER } from "../../../../planner/monster-types";
import { type Rect, hudRects, rectsOverlap } from "../../../../game/render/layout";
import {
  DEFAULT_FACE_POP_CONFIG as CFG,
  EMPTY_FACE_POP,
  type FacePopInput,
  selectFaceCards,
} from "../../../../game/ui/face-pop/face-pop-model";
import { faceCardRect, faceCardSize } from "../../../../game/ui/face-pop/face-pop-placement";

const VIEWPORTS = [
  { width: 1536, height: 864 },
  { width: 1920, height: 1080 },
];

function run(viewport: (typeof VIEWPORTS)[number], woody: Rect | null, dists: readonly number[]) {
  const h = hudRects(viewport);
  const i: FacePopInput = {
    tick: 0,
    screen: "playing",
    catcher: null,
    monsters: dists.map((d, k) => ({ index: k, name: MONSTER_ORDER[k]!, inDen: false, frightened: false, distCells: d })),
    layout: { viewport, woody, hud: [h.score, h.highScore, h.lives] },
  };
  return { out: selectFaceCards(i, EMPTY_FACE_POP, CFG), hud: i.layout.hud, input: i };
}

describe("face card placement", () => {
  it("card size is 160 to 220 px tall at 1536x864, scales with the viewport and is at most 25% wide", () => {
    const s = faceCardSize(VIEWPORTS[0]!);
    expect(s.height).toBeGreaterThanOrEqual(160);
    expect(s.height).toBeLessThanOrEqual(220);
    const big = faceCardSize(VIEWPORTS[1]!);
    expect(big.height).toBeGreaterThan(s.height);
    for (const v of VIEWPORTS) expect(faceCardSize(v).width).toBeLessThanOrEqual(v.width * 0.25);
  });

  it("returns no card when no spot is free (Woody covering the whole screen)", () => {
    const v = VIEWPORTS[0]!;
    const r = run(v, { x: 0, y: 0, width: v.width, height: v.height }, [1]);
    expect(r.out.cards).toHaveLength(0);
    expect(r.out.next.shown).toHaveLength(0);
  });

  it("keeps a card on the same edge while that edge stays free", () => {
    const v = VIEWPORTS[0]!;
    const a = run(v, { x: 700, y: 400, width: 50, height: 50 }, [1]);
    const b = selectFaceCards(a.input, a.out.next, CFG);
    expect(b.cards[0]?.edge).toBe(a.out.cards[0]?.edge);
  });

  for (const v of VIEWPORTS) {
    it(`property at ${v.width}x${v.height}: no card overlaps Woody, the score, the lives or the other card`, () => {
      const woodyArb = fc.record({
        x: fc.integer({ min: 0, max: v.width }),
        y: fc.integer({ min: 0, max: v.height }),
        width: fc.integer({ min: 10, max: 120 }),
        height: fc.integer({ min: 10, max: 120 }),
      });
      fc.assert(
        fc.property(woodyArb, fc.array(fc.double({ min: 0, max: 4, noNaN: true }), { minLength: 4, maxLength: 4 }), (w, d) => {
          const r = run(v, w, d);
          const rects = r.out.cards.map((c) => faceCardRect(c.edge, v));
          for (const [i, rect] of rects.entries()) {
            expect(rectsOverlap(rect, w)).toBe(false);
            for (const h of r.hud) expect(rectsOverlap(rect, h)).toBe(false);
            for (const other of rects.slice(i + 1)) expect(rectsOverlap(rect, other)).toBe(false);
            expect(rect.x).toBeGreaterThanOrEqual(0);
            expect(rect.y).toBeGreaterThanOrEqual(0);
            expect(rect.x + rect.width).toBeLessThanOrEqual(v.width);
            expect(rect.y + rect.height).toBeLessThanOrEqual(v.height);
          }
        }),
      );
    });

    it(`at ${v.width}x${v.height} a small Woody anywhere still leaves room for two cards`, () => {
      fc.assert(
        fc.property(fc.integer({ min: 0, max: v.width }), fc.integer({ min: 0, max: v.height }), (x, y) => {
          const r = run(v, { x, y, width: 50, height: 50 }, [1, 2, 3, 4]);
          expect(r.out.cards).toHaveLength(2);
        }),
      );
    });
  }
});
