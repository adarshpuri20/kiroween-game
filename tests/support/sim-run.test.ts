import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { createRound } from "../../game/sim/state";
import { buildSyntheticMaze } from "./synthetic-maze";
import { deepFreeze, makeCtx, runSim, simEventsArb } from "./sim-run";

const maze = buildSyntheticMaze({ cols: 3, rows: 3, spacing: 30, seed: 1 });

describe("runSim", () => {
  it("returns one state and one effects list per Tick", () => {
    const ctx = makeCtx(maze);
    const initial = createRound(ctx, 0);
    const run = runSim(ctx, initial, [[], [{ type: "pause" }], [], [{ type: "dir", dir: "up" }]]);
    expect(run.states).toHaveLength(4);
    expect(run.effects).toHaveLength(4);
    expect(run.final).toBe(run.states[3]);
    expect(runSim(ctx, createRound(ctx, 0), 0).final.tick).toBe(0);
  });

  it("counts Ticks when given a number and advances the countdown", () => {
    const ctx = makeCtx(maze);
    const run = runSim(ctx, createRound(ctx, 0), 5);
    expect(run.states.map((s) => s.tick)).toEqual([1, 2, 3, 4, 5]);
  });

  it("generated sequences have 1 to 600 Ticks of 0 to 2 events", () => {
    fc.assert(
      fc.property(simEventsArb(), (seq) => {
        expect(seq.length).toBeGreaterThanOrEqual(1);
        expect(seq.length).toBeLessThanOrEqual(600);
        for (const events of seq) expect(events.length).toBeLessThanOrEqual(2);
      }),
      { numRuns: 20 },
    );
  });
});

describe("deepFreeze", () => {
  it("rejects mutation of nested objects and arrays", () => {
    const value = deepFreeze({ a: { b: [1, 2] } });
    expect(() => {
      value.a.b.push(3);
    }).toThrow(TypeError);
    expect(() => {
      value.a.b = [];
    }).toThrow(TypeError);
  });

  it("freezes Map contents", () => {
    const m = deepFreeze(new Map([[1, { x: 1 }]]));
    expect(() => {
      m.get(1)!.x = 2;
    }).toThrow(TypeError);
  });

  it("freezes the states runSim returns", () => {
    const ctx = makeCtx(maze);
    const run = runSim(ctx, createRound(ctx, 0), 1);
    expect(Object.isFrozen(run.initial)).toBe(true);
    expect(Object.isFrozen(run.states[0])).toBe(true);
    expect(Object.isFrozen(run.states[0]!.timers)).toBe(true);
  });
});
