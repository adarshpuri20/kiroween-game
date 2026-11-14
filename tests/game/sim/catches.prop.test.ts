// monster-agents, Property 19: Catch chain
// monster-agents, Property 20: Lives and Den_Wait
// **Validates: Requirements 10.1, 10.2, 10.3, 10.4, 10.8, 10.9, 10.10**
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG } from "../../../game/config";
import { resolveCatches } from "../../../game/sim/catches";
import { createRound, type GameState, type SimContext } from "../../../game/sim/state";
import type { Maze } from "../../../maze/types";
import { buildMazeIndex } from "../../../planner/maze-index";
import { propConfig } from "../../support/prop-config";

const maze: Maze = {
  generatorVersion: "test",
  attribution: "© OpenStreetMap contributors",
  neighbourhoodId: "catch-prop",
  seed: 0,
  bbox: { south: 0, west: 0, north: 1, east: 1 },
  origin: { lat: 0.5, lon: 0.5 },
  junctions: [
    { id: 1, x: 0, y: 0 },
    { id: 2, x: 40, y: 0 },
    { id: 3, x: 40, y: 40 },
  ],
  corridors: [
    { id: "a", from: 1, to: 2, length: 40, polyline: [[0, 0], [40, 0]] },
    { id: "b", from: 2, to: 3, length: 40, polyline: [[40, 0], [40, 40]] },
  ],
  treats: [{ corridorId: "a", distance: 12 }],
  powerUps: [{ junctionId: 3 }],
  puppyStart: 1,
  den: 3,
};
const ctx: SimContext = { maze, index: buildMazeIndex(maze), config: DEFAULT_CONFIG };
const CHAIN = DEFAULT_CONFIG.points.catchChain;
const J2 = { kind: "junction", junctionId: 2 } as const;
const J1 = { kind: "junction", junctionId: 1 } as const; // 40 m from Woody, out of range

type Slot = { released: boolean; mode: "normal" | "frightened"; near: boolean };
const slotArb: fc.Arbitrary<Slot> = fc.record({
  released: fc.boolean(),
  mode: fc.constantFrom("normal" as const, "frightened" as const),
  near: fc.boolean(),
});

function build(slots: readonly Slot[], chain: number): GameState {
  const base = createRound(ctx, 0);
  return {
    ...base,
    screen: "playing",
    chain,
    woody: { ...base.woody, pos: J2 },
    monsters: base.monsters.map((m, i) => {
      const s = slots[i]!;
      return { ...m, pos: s.near ? J2 : J1, released: s.released, mode: s.mode };
    }),
    timers: { ...base.timers, countdown: 0, grace: 0, frightened: 300 },
  };
}

describe("Property 19: Catch chain", () => {
  it("the n-th catch since the last Power_Up scores the chain value, and a restart begins at 200", () => {
    // Each step is a Power_Up (restart) or a catch of monster 0..3.
    const stepArb = fc.oneof(fc.constant(-1), fc.integer({ min: 0, max: 3 }));
    fc.assert(
      fc.property(fc.array(stepArb, { minLength: 1, maxLength: 30 }), (steps) => {
        let state = build([0, 1, 2, 3].map(() => ({ released: true, mode: "frightened" as const, near: false })), 0);
        let n = 0;
        for (const s of steps) {
          if (s === -1) {
            state = { ...state, chain: 0 }; // what `step` does on a Power_Up
            n = 0;
            continue;
          }
          const placed: GameState = {
            ...state,
            monsters: state.monsters.map((m, i) => (i === s ? { ...m, pos: J2, released: true, mode: "frightened" as const } : m)),
          };
          const r = resolveCatches(placed, ctx);
          expect(r.state.score - state.score).toBe(CHAIN[Math.min(n, 3)]);
          n += 1;
          state = r.state;
        }
      }),
      propConfig("monster-agents, Property 19: Catch chain"),
    );
  });
});

describe("Property 20: Lives and Den_Wait", () => {
  it("one life for normal catches, none for a frightened catch, held monsters never caught, Den_Wait alone", () => {
    fc.assert(
      fc.property(fc.array(slotArb, { minLength: 4, maxLength: 4 }), fc.integer({ min: 0, max: 5 }), (slots, chain) => {
        const before = build(slots, chain);
        const r = resolveCatches(before, ctx);
        const caught = slots.map((s) => s.released && s.near);
        const frightened = slots.map((s, i) => caught[i]! && s.mode === "frightened");
        const anyFrightened = frightened.some(Boolean);
        const anyNormal = slots.some((s, i) => caught[i]! && s.mode === "normal");

        if (anyFrightened) {
          expect(r.state.lives).toBe(before.lives);
          expect(r.state.screen).toBe("playing");
          let n = chain;
          let gain = 0;
          before.monsters.forEach((m, i) => {
            const after = r.state.monsters[i]!;
            if (frightened[i]) {
              gain += CHAIN[Math.min(n, 3)]!;
              n += 1;
              expect(after.denWait).toBe(180);
              expect(after.pos).toEqual({ kind: "junction", junctionId: 3 });
              expect(after.released).toBe(false);
            } else {
              expect(after).toEqual(m); // other monsters unchanged, no Den_Wait started
            }
          });
          expect(r.state.score).toBe(gain);
        } else if (anyNormal) {
          expect(r.state.lives).toBe(before.lives - 1);
        } else {
          expect(r.state).toEqual(before);
          expect(r.effects).toEqual([]);
        }
      }),
      propConfig("monster-agents, Property 20: Lives and Den_Wait"),
    );
  });
});
