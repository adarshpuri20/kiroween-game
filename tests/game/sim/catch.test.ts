import { describe, expect, it } from "vitest";
import { isCatch } from "../../../game/sim/catch";
import type { Maze } from "../../../maze/types";
import { buildMazeIndex } from "../../../planner/maze-index";
import type { Position } from "../../../planner/types";

// U shape: a (0,0)->(0,20), c (0,20)->(2,20), b (2,0)->(2,20) reversed as 3 -> 4.
function uMaze(): Maze {
  return {
    generatorVersion: "t",
    attribution: "t",
    neighbourhoodId: "t",
    seed: 0,
    bbox: { south: 0, west: 0, north: 1, east: 1 },
    origin: { lat: 0, lon: 0 },
    junctions: [
      { id: 1, x: 0, y: 0 },
      { id: 2, x: 0, y: 20 },
      { id: 3, x: 2, y: 0 },
      { id: 4, x: 2, y: 20 },
    ],
    corridors: [
      { id: "a", from: 1, to: 2, length: 20, polyline: [[0, 0], [0, 20]] },
      { id: "c", from: 2, to: 4, length: 2, polyline: [[0, 20], [2, 20]] },
      { id: "b", from: 3, to: 4, length: 20, polyline: [[2, 0], [2, 20]] },
    ],
    treats: [],
    powerUps: [],
    puppyStart: 1,
    den: 4,
  };
}

const C = (corridorId: string, distance: number): Position => ({ kind: "corridor", corridorId, distance });

describe("isCatch", () => {
  const index = buildMazeIndex(uMaze());

  it("catches inside the radius on one Corridor", () => {
    expect(isCatch(index, C("a", 5), C("a", 7), 3)).toBe(true);
  });

  it("does not catch outside the radius", () => {
    expect(isCatch(index, C("a", 5), C("a", 9), 3)).toBe(false);
  });

  it("does not catch when straight distance is inside but Path_Length is outside", () => {
    // Straight distance 2 m, route 10 + 2 + 10 = 22 m.
    expect(isCatch(index, C("a", 10), C("b", 10), 3)).toBe(false);
  });

  it("catches exactly at the radius", () => {
    expect(isCatch(index, C("a", 5), C("a", 8), 3)).toBe(true);
    expect(isCatch(index, C("a", 5), C("a", 8.001), 3)).toBe(false);
  });

  it("catches across a Junction within the radius", () => {
    expect(isCatch(index, C("a", 19), C("c", 1), 3)).toBe(true);
  });

  it("is not a catch for an unknown Position", () => {
    expect(isCatch(index, C("zz", 1), C("a", 1), 3)).toBe(false);
  });
});
