import { describe, expect, it } from "vitest";
import type { Maze } from "../../../maze/types";
import { buildMazeIndex } from "../../../planner/maze-index";
import { DEFAULT_CONFIG } from "../../../game/config";
import { createRound, resetPositions, restartStage, type SimContext } from "../../../game/sim/state";

function handMaze(): Maze {
  return {
    generatorVersion: "test",
    attribution: "© OpenStreetMap contributors",
    neighbourhoodId: "test-hood",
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
      { corridorId: "a", distance: 24 },
      { corridorId: "b", distance: 12 },
    ],
    powerUps: [{ junctionId: 3 }],
    puppyStart: 1,
    den: 3,
  };
}

function makeCtx(): SimContext {
  const maze = handMaze();
  return { maze, index: buildMazeIndex(maze), config: DEFAULT_CONFIG };
}

describe("createRound", () => {
  it("sets the initial values", () => {
    const s = createRound(makeCtx(), 120);
    expect(s.screen).toBe("countdown");
    expect(s.timers.countdown).toBe(180);
    expect(s.timers.grace).toBe(0);
    expect(s.lives).toBe(3);
    expect(s.score).toBe(0);
    expect(s.highScore).toBe(120);
    expect(s.highScoreAtStart).toBe(120);
    expect(s.tick).toBe(0);
    expect(s.resetEpoch).toBe(0);
    expect(s.woody.pos).toEqual({ kind: "junction", junctionId: 1 });
    expect(s.woody.heading).toEqual({ x: 0, y: 0 });
    expect(s.monsters.map((m) => m.name)).toEqual(["wolfy", "drac", "mummie", "franky"]);
    for (const m of s.monsters) {
      expect(m.pos).toEqual({ kind: "junction", junctionId: 3 });
      expect(m.plan).toEqual([]);
      expect(m.released).toBe(false);
      expect(m.mode).toBe("normal");
      expect(m.denWait).toBe(0);
      expect(m.intentSeq).toBe(0);
    }
    expect(s.woody.trail).toEqual([]);
    expect(s.chain).toBe(0);
    expect(s.releaseClock).toBe(0);
    expect(s.beat).toEqual({ index: 0, phase: 0 });
    expect(s.treatsLeft).toBe(3);
    expect(s.treatsEaten).toEqual([false, false, false]);
    expect(s.powerUpsTaken).toEqual([false]);
    expect(s.input).toBeNull();
  });
});

describe("resetPositions and restartStage", () => {
  it("resetPositions increments resetEpoch and keeps Treats", () => {
    const ctx = makeCtx();
    const played = {
      ...createRound(ctx, 0),
      screen: "playing" as const,
      treatsEaten: [true, false, false],
      treatsLeft: 2,
      input: "left" as const,
      monsters: createRound(ctx, 0).monsters.map((m) => ({ ...m, denWait: 4, released: true })),
      chain: 2,
      timers: { countdown: 0, grace: 5, frightened: 9, stageClear: 0, deathBeat: 0 },
    };
    const r = resetPositions(played, ctx);
    expect(r.resetEpoch).toBe(1);
    expect(r.screen).toBe("countdown");
    expect(r.timers.frightened).toBe(0);
    expect(r.monsters.every((m) => m.denWait === 0 && !m.released)).toBe(true);
    expect(r.chain).toBe(0);
    expect(r.input).toBeNull();
    expect(r.treatsEaten).toEqual([true, false, false]);
  });

  it("restartStage keeps score and lives and restores Treats and Power_Ups", () => {
    const ctx = makeCtx();
    const cleared = {
      ...createRound(ctx, 50),
      screen: "stageCleared" as const,
      score: 130,
      lives: 2,
      treatsEaten: [true, true, true],
      powerUpsTaken: [true],
      treatsLeft: 0,
    };
    const r = restartStage(cleared, ctx);
    expect(r.score).toBe(130);
    expect(r.lives).toBe(2);
    expect(r.highScore).toBe(50);
    expect(r.treatsEaten).toEqual([false, false, false]);
    expect(r.powerUpsTaken).toEqual([false]);
    expect(r.treatsLeft).toBe(3);
    expect(r.screen).toBe("countdown");
    expect(r.timers.countdown).toBe(180);
    expect(r.resetEpoch).toBe(1);
  });
});

describe("serialisation", () => {
  it("round-trips through JSON.stringify", () => {
    const s = createRound(makeCtx(), 7);
    expect(JSON.parse(JSON.stringify(s))).toEqual(s);
  });
});
