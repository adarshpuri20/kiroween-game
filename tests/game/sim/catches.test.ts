// monster-agents task 4.5: per-monster catches, Catch_Chain, separate Den_Wait (Requirement 10).
import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG } from "../../../game/config";
import { catchFrightened, chainValue, resolveCatches } from "../../../game/sim/catches";
import { tickDenWaits } from "../../../game/sim/screens";
import { createRound, type GameState, type SimContext } from "../../../game/sim/state";
import { step } from "../../../game/sim/step";
import type { Maze } from "../../../maze/types";
import { buildMazeIndex } from "../../../planner/maze-index";
import type { Position } from "../../../planner/types";

const maze: Maze = {
  generatorVersion: "test",
  attribution: "© OpenStreetMap contributors",
  neighbourhoodId: "catch-hood",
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
  treats: [
    { corridorId: "a", distance: 12 },
    { corridorId: "b", distance: 12 },
  ],
  powerUps: [{ junctionId: 3 }],
  puppyStart: 1,
  den: 3,
};
const ctx: SimContext = { maze, index: buildMazeIndex(maze), config: DEFAULT_CONFIG };
const J2: Position = { kind: "junction", junctionId: 2 };
const DEN: Position = { kind: "junction", junctionId: 3 };
const DEN_TICKS = 180;

type Spec = { released?: boolean; mode?: "normal" | "frightened" };

/** Woody stopped at Junction 2; each listed monster sits on him, the rest wait at the Den. */
function arrange(near: Record<number, Spec>, over: Partial<GameState> = {}): GameState {
  const base = createRound(ctx, 0);
  return {
    ...base,
    screen: "playing",
    woody: { ...base.woody, pos: J2 },
    monsters: base.monsters.map((m, i) => {
      const spec = near[i];
      if (spec === undefined) return m;
      return { ...m, pos: J2, released: spec.released ?? true, mode: spec.mode ?? "normal" };
    }),
    timers: { ...base.timers, countdown: 0, grace: 0, frightened: 300 },
    ...over,
  };
}

describe("catching each monster (10.2, 10.4)", () => {
  for (const [i, name] of ["wolfy", "drac", "mummie", "franky"].entries()) {
    it(`a frightened ${name} adds 200, goes to the Den alone and waits 180 Ticks`, () => {
      const before = arrange({ [i]: { mode: "frightened" } }, { score: 30 });
      const r = resolveCatches(before, ctx);
      expect(r.state.score).toBe(230);
      expect(r.state.lives).toBe(3);
      expect(r.state.screen).toBe("playing");
      const caught = r.state.monsters[i]!;
      expect(caught.name).toBe(name);
      expect(caught.pos).toEqual(DEN);
      expect(caught.released).toBe(false);
      expect(caught.mode).toBe("normal");
      expect(caught.denWait).toBe(DEN_TICKS);
      expect(r.state.timers.frightened).toBe(300);
      r.state.monsters.forEach((m, k) => {
        if (k !== i) expect(m).toEqual(before.monsters[k]);
      });
      expect(before.score).toBe(30);
    });
  }
});

describe("Catch_Chain (10.2, 10.3, 10.12)", () => {
  it("scores 200, 400, 800, 1600 and then stays at 1600", () => {
    let s = arrange({});
    const gains: number[] = [];
    for (let n = 0; n < 6; n++) {
      s = { ...s, monsters: s.monsters.map((m, i) => (i === 0 ? { ...m, pos: J2, released: true, mode: "frightened" as const } : m)) };
      const r = resolveCatches(s, ctx);
      gains.push(r.state.score - s.score);
      s = r.state;
    }
    expect(gains).toEqual([200, 400, 800, 1600, 1600, 1600]);
    expect(chainValue(0, ctx)).toBe(DEFAULT_CONFIG.points.catchChain[0]);
  });

  it("four frightened monsters caught in one Tick score 200 + 400 + 800 + 1600", () => {
    const frightened: Spec = { mode: "frightened" };
    const r = resolveCatches(arrange({ 0: frightened, 1: frightened, 2: frightened, 3: frightened }), ctx);
    expect(r.state.score).toBe(3000);
    expect(r.effects.map((e) => (e.kind === "catch" ? e.value : -1))).toEqual([200, 400, 800, 1600]);
  });

  it("a new Power_Up restarts the chain at 200", () => {
    // Woody is 0.5 m before the Power_Up at Junction 3; the chain was at step 2.
    const base = arrange({}, { chain: 2, treatsLeft: 5 });
    const s: GameState = {
      ...base,
      woody: { pos: { kind: "corridor", corridorId: "b", distance: 39.5 }, dir: 1, heading: { x: 0, y: 1 }, arrivedBy: null, trail: [] },
      timers: { ...base.timers, grace: 1000, frightened: 0 },
    };
    const r = step(s, ctx, []);
    expect(r.state.powerUpsTaken).toEqual([true]);
    expect(r.state.chain).toBe(0);
  });
});

describe("life loss and Tick rules (10.7 to 10.10)", () => {
  it("two normal monsters in range cost exactly one life", () => {
    const r = resolveCatches(arrange({ 0: {}, 2: {} }), ctx);
    expect(r.state.lives).toBe(2);
    expect(r.state.screen).toBe("countdown");
    expect(r.state.monsters.every((m) => !m.released && m.denWait === 0)).toBe(true);
  });

  it("a frightened catch costs no life even when a normal monster is also in range", () => {
    const before = arrange({ 0: { mode: "frightened" }, 1: {} });
    const r = resolveCatches(before, ctx);
    expect(r.state.lives).toBe(3);
    expect(r.state.score).toBe(200);
    expect(r.state.screen).toBe("playing");
    expect(r.state.monsters[1]).toEqual(before.monsters[1]);
  });

  it("a held monster is never caught", () => {
    const r = resolveCatches(arrange({ 0: { released: false }, 1: { released: false, mode: "frightened" } }), ctx);
    expect(r.state.lives).toBe(3);
    expect(r.state.score).toBe(0);
    expect(r.effects).toEqual([]);
  });
});

describe("separate Den_Wait (10.4)", () => {
  it("each caught monster has its own Den_Wait, counted from its own catch", () => {
    const first = catchFrightened(arrange({ 0: { mode: "frightened" }, 1: { mode: "frightened" } }), 0, ctx).state;
    const later = { ...first, monsters: tickDenWaits(first.monsters) };
    const second = catchFrightened(later, 1, ctx).state;
    expect(second.monsters[0]!.denWait).toBe(DEN_TICKS - 1);
    expect(second.monsters[1]!.denWait).toBe(DEN_TICKS);
    expect(second.monsters[2]!.denWait).toBe(0);
  });
});

describe("effects of a catch Tick (10.11)", () => {
  it("reports the chain value for the pop-up and the highScore Effect, in that order", () => {
    const base = arrange({}, { chain: 1 });
    const s: GameState = {
      ...base,
      monsters: base.monsters.map((m, i) =>
        i === 0 ? { ...m, mode: "frightened" as const, released: true, pos: { kind: "corridor" as const, corridorId: "a", distance: 38.5 } } : m,
      ),
    };
    const r = step(s, ctx, []);
    expect(r.state.score).toBe(400);
    expect(r.effects).toEqual([
      { kind: "catch", monster: "wolfy", value: 400 },
      { kind: "highScore", neighbourhoodId: "catch-hood", value: 400 },
    ]);
  });
});
