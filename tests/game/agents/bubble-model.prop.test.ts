// monster-agents, Property 22: Bubbles
// **Validates: Requirements 13.1, 13.2, 13.6, 13.8, 13.11**
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  BUBBLE_MARGIN,
  BUBBLE_TICKS,
  EMPTY_BUBBLES,
  type BubbleModel,
  bubbleSize,
  updateBubbles,
} from "../../../game/agents/bubble-model";
import type { GameState } from "../../../game/sim/state";
import { MONSTER_ORDER } from "../../../planner/monster-types";

const CANVAS = { width: 640, height: 480 };

const anchorArb = fc.option(
  fc.record({ x: fc.integer({ min: -300, max: 1000 }), y: fc.integer({ min: -300, max: 900 }) }),
  { nil: null },
);

const frameArb = fc.record({
  dt: fc.integer({ min: 0, max: 40 }),
  screen: fc.constantFrom("playing", "playing", "playing", "paused", "countdown", "gameOver"),
  seqs: fc.array(fc.integer({ min: 0, max: 3 }), { minLength: 4, maxLength: 4 }),
  anchors: fc.array(anchorArb, { minLength: 4, maxLength: 4 }),
});

function build(tick: number, f: { screen: string; seqs: number[] }): GameState {
  return {
    screen: f.screen,
    tick,
    monsters: MONSTER_ORDER.map((name, i) => ({ name, intent: `go ${i}`, intentSeq: f.seqs[i] })),
  } as unknown as GameState;
}

describe("Property 22: Bubbles", () => {
  it("holds for any sequence of states and anchors", () => {
    fc.assert(
      fc.property(fc.array(frameArb, { minLength: 1, maxLength: 30 }), (frames) => {
        let model: BubbleModel = EMPTY_BUBBLES;
        let tick = 0;
        const born: (number | null)[] = [null, null, null, null];
        for (const f of frames) {
          tick += f.dt;
          const state = build(tick, f);
          const before = JSON.stringify(state);
          const prev = model;
          model = updateBubbles(model, state, f.anchors, CANVAS);
          // never mutates the state, and is pure
          expect(JSON.stringify(state)).toBe(before);
          expect(updateBubbles(prev, state, f.anchors, CANVAS)).toEqual(model);
          expect(model.shown).toHaveLength(4);
          model.shown.forEach((b, i) => {
            if (f.screen !== "playing") {
              expect(b).toBeNull();
              born[i] = null;
              return;
            }
            const changed = f.seqs[i] !== (prev.seen[i] ?? 0);
            if (changed) born[i] = tick;
            if (b === null) return;
            expect(b.monster).toBe(MONSTER_ORDER[i]);
            // appears only after a change, lasts at most 90 Ticks
            expect(born[i]).not.toBeNull();
            expect(b.ticksLeft).toBe(BUBBLE_TICKS - (tick - (born[i] as number)));
            expect(b.ticksLeft).toBeGreaterThan(0);
            // inside the canvas
            const { w, h } = bubbleSize(b.text);
            expect(b.x - w / 2).toBeGreaterThanOrEqual(BUBBLE_MARGIN - 1e-9);
            expect(b.x + w / 2).toBeLessThanOrEqual(CANVAS.width - BUBBLE_MARGIN + 1e-9);
            expect(b.y - h / 2).toBeGreaterThanOrEqual(BUBBLE_MARGIN - 1e-9);
            expect(b.y + h / 2).toBeLessThanOrEqual(CANVAS.height - BUBBLE_MARGIN + 1e-9);
          });
        }
      }),
      { numRuns: 200 },
    );
  });
});
