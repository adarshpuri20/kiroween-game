import { describe, expect, it } from "vitest";
import type { Maze } from "../../maze/types";
import { distancesFrom, seedsOf } from "../../planner/distances";
import { MinHeap } from "../../planner/heap";
import { buildMazeIndex } from "../../planner/maze-index";

// Junctions 1 (0,0), 2 (10,0), 3 (10,20), 4 (isolated). Corridors: A 1-2 (10 m), B 2-3 (20 m),
// C 1-3 (35 m, longer than A+B), L loop at 3 (12.5 m).
function makeMaze(): Maze {
  return {
    generatorVersion: "test",
    attribution: "test",
    neighbourhoodId: "test",
    seed: 0,
    bbox: { south: 0, west: 0, north: 1, east: 1 },
    origin: { lat: 0, lon: 0 },
    junctions: [
      { id: 1, x: 0, y: 0 },
      { id: 2, x: 10, y: 0 },
      { id: 3, x: 10, y: 20 },
      { id: 4, x: 99, y: 99 },
    ],
    corridors: [
      { id: "A", from: 1, to: 2, length: 10, polyline: [[0, 0], [10, 0]] },
      { id: "B", from: 2, to: 3, length: 20, polyline: [[10, 0], [10, 20]] },
      { id: "C", from: 1, to: 3, length: 35, polyline: [[0, 0], [10, 20]] },
      { id: "L", from: 3, to: 3, length: 12.5, polyline: [[10, 20], [14, 20], [10, 20]] },
    ],
    treats: [],
    powerUps: [],
    puppyStart: 1,
    den: 3,
  };
}

describe("MinHeap", () => {
  it("pops in (distanceMm, junctionId) order, ties by junction id", () => {
    const heap = new MinHeap();
    const input = [
      { distanceMm: 50, junctionId: 9 },
      { distanceMm: 10, junctionId: 4 },
      { distanceMm: 50, junctionId: 2 },
      { distanceMm: 10, junctionId: 1 },
      { distanceMm: 0, junctionId: 7 },
      { distanceMm: 50, junctionId: 5 },
    ];
    for (const item of input) heap.push(item);
    expect(heap.size).toBe(6);
    const out = [];
    for (let i = heap.pop(); i !== undefined; i = heap.pop()) out.push(i);
    expect(out).toEqual([
      { distanceMm: 0, junctionId: 7 },
      { distanceMm: 10, junctionId: 1 },
      { distanceMm: 10, junctionId: 4 },
      { distanceMm: 50, junctionId: 2 },
      { distanceMm: 50, junctionId: 5 },
      { distanceMm: 50, junctionId: 9 },
    ]);
    expect(heap.pop()).toBeUndefined();
  });
});

describe("seedsOf", () => {
  const index = buildMazeIndex(makeMaze());

  it("gives cost 0 for a Junction", () => {
    expect(seedsOf(index, { kind: "junction", junctionId: 2 })).toEqual({
      ok: true,
      value: [{ junctionId: 2, costMm: 0 }],
    });
  });

  it("splits a mid-Corridor Position into both end Junctions", () => {
    expect(seedsOf(index, { kind: "corridor", corridorId: "B", distance: 7.25 })).toEqual({
      ok: true,
      value: [
        { junctionId: 2, costMm: 7250 },
        { junctionId: 3, costMm: 12750 },
      ],
    });
  });

  it("keeps the smaller seed cost on a self-loop", () => {
    expect(seedsOf(index, { kind: "corridor", corridorId: "L", distance: 4 })).toEqual({
      ok: true,
      value: [{ junctionId: 3, costMm: 4000 }],
    });
    expect(seedsOf(index, { kind: "corridor", corridorId: "L", distance: 10 })).toEqual({
      ok: true,
      value: [{ junctionId: 3, costMm: 2500 }],
    });
  });
});

describe("distancesFrom", () => {
  const index = buildMazeIndex(makeMaze());

  it("computes millimetre distances from a Junction and skips unreachable ones", () => {
    const r = distancesFrom(index, { kind: "junction", junctionId: 1 });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect([...r.value.entries()].sort((a, b) => a[0] - b[0])).toEqual([
      [1, 0],
      [2, 10000],
      [3, 30000],
    ]);
    expect(r.value.has(4)).toBe(false);
  });

  it("seeds from a mid-Corridor Position", () => {
    const r = distancesFrom(index, { kind: "corridor", corridorId: "A", distance: 4 });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.get(1)).toBe(4000);
    expect(r.value.get(2)).toBe(6000);
    expect(r.value.get(3)).toBe(26000); // 6 + 20 via B beats 4 + 35 via C
  });

  it("returns a PlannerError for unknown references", () => {
    expect(distancesFrom(index, { kind: "junction", junctionId: 42 })).toEqual({
      ok: false,
      error: { kind: "unknown-junction", junctionId: 42 },
    });
    expect(distancesFrom(index, { kind: "corridor", corridorId: "Z", distance: 1 })).toEqual({
      ok: false,
      error: { kind: "unknown-corridor", corridorId: "Z" },
    });
    expect(distancesFrom(index, { kind: "corridor", corridorId: "A", distance: 11 })).toEqual({
      ok: false,
      error: { kind: "distance-out-of-range", corridorId: "A", distance: 11 },
    });
  });
});
