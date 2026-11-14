import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG } from "../../../game/config";
import { createRound, resetPositions, type SimContext } from "../../../game/sim/state";
import { recordTrail } from "../../../game/sim/trail";
import { buildMazeIndex } from "../../../planner/maze-index";
import type { Maze } from "../../../maze/types";
import type { Position } from "../../../planner/types";

const c = DEFAULT_CONFIG;
const at = (d: number): Position => ({ kind: "corridor", corridorId: "A", distance: d });

describe("recordTrail", () => {
  it("appends only on every 15th playing Tick", () => {
    let trail: readonly Position[] = [];
    for (let phase = 0; phase < 60; phase++) trail = recordTrail(trail, at(phase + 1), phase, c);
    expect(trail).toEqual([at(1), at(16), at(31), at(46)]);
  });

  it("keeps only the last 8 points, oldest first", () => {
    let trail: readonly Position[] = [];
    for (let i = 0; i < 12; i++) trail = recordTrail(trail, at(i + 1), 0, c);
    expect(trail).toHaveLength(8);
    expect(trail[0]).toEqual(at(5));
    expect(trail[7]).toEqual(at(12));
  });

  it("does not mutate the input trail", () => {
    const trail = [at(1)];
    recordTrail(trail, at(2), 0, c);
    expect(trail).toEqual([at(1)]);
  });

  it("is cleared by a reset", () => {
    const maze: Maze = {
      generatorVersion: "t",
      attribution: "t",
      neighbourhoodId: "t",
      seed: 0,
      bbox: { south: 0, west: 0, north: 1, east: 1 },
      origin: { lat: 0, lon: 0 },
      junctions: [{ id: 1, x: 0, y: 0 }, { id: 2, x: 100, y: 0 }],
      corridors: [{ id: "A", from: 1, to: 2, length: 100, polyline: [[0, 0], [100, 0]] }],
      treats: [],
      powerUps: [],
      puppyStart: 1,
      den: 2,
    };
    const ctx: SimContext = { maze, index: buildMazeIndex(maze), config: c };
    const round = createRound(ctx, 0);
    const dirty = { ...round, woody: { ...round.woody, trail: [at(1), at(2)] } };
    expect(resetPositions(dirty, ctx).woody.trail).toEqual([]);
  });
});
