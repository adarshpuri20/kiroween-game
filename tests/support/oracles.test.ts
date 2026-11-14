import { describe, expect, it } from "vitest";
import type { Maze } from "../../maze/types";
import {
  expandPosition,
  floydWarshall,
  referenceShortestLength,
} from "./oracles";

// Junctions 1-2-3 in a line (A: 1-2 = 10 m, B: 2-3 = 20 m), parallel C: 1-2 = 15 m,
// self-loop D at 3 (30 m), and isolated junction 9.
const line = (x0: number, x1: number): [number, number][] => [
  [x0, 0],
  [x1, 0],
];
const maze = {
  junctions: [1, 2, 3, 9].map((id) => ({ id, x: id, y: 0 })),
  corridors: [
    { id: "A", from: 1, to: 2, length: 10, polyline: line(0, 10) },
    { id: "B", from: 2, to: 3, length: 20, polyline: line(10, 30) },
    { id: "C", from: 1, to: 2, length: 15, polyline: line(0, 15) },
    { id: "D", from: 3, to: 3, length: 30, polyline: line(30, 60) },
  ],
  treats: [],
  powerUps: [],
} as unknown as Maze;

const j = (junctionId: number) => ({ kind: "junction" as const, junctionId });
const c = (corridorId: string, distance: number) => ({ kind: "corridor" as const, corridorId, distance });

describe("floydWarshall", () => {
  const fw = floydWarshall(maze);
  const d = (a: number, b: number) => fw.dist[fw.slot.get(a)!]![fw.slot.get(b)!];

  it("gives shortest distances in mm, using the shorter parallel Corridor", () => {
    expect(d(1, 2)).toBe(10000);
    expect(d(1, 3)).toBe(30000);
    expect(d(3, 1)).toBe(30000);
    expect(d(2, 2)).toBe(0);
  });
  it("leaves an unreachable Junction at Infinity", () => {
    expect(d(1, 9)).toBe(Infinity);
  });
});

describe("expandPosition", () => {
  it("expands a Junction to itself at cost 0", () => {
    expect(expandPosition(maze, j(2))).toEqual([{ junctionId: 2, costMm: 0 }]);
  });
  it("expands a mid-Corridor Position to both ends", () => {
    expect(expandPosition(maze, c("B", 5))).toEqual([
      { junctionId: 2, costMm: 5000 },
      { junctionId: 3, costMm: 15000 },
    ]);
  });
  it("gives nothing for unknown references", () => {
    expect(expandPosition(maze, j(77))).toEqual([]);
    expect(expandPosition(maze, c("Z", 1))).toEqual([]);
  });
});

describe("referenceShortestLength", () => {
  it("takes the direct route on a shared Corridor", () => {
    expect(referenceShortestLength(maze, c("B", 4), c("B", 9))).toBe(5);
  });
  it("leaves through the ends when that is shorter than the direct route", () => {
    // C is 15 m: positions 1 and 14 are 13 m apart directly, 1 + 10 + 1 = 12 m via A.
    expect(referenceShortestLength(maze, c("C", 1), c("C", 14))).toBe(12);
  });
  it("goes around a self-loop", () => {
    // D is 30 m: positions 2 and 28 are 26 m apart directly, 2 + 2 = 4 m via the loop end.
    expect(referenceShortestLength(maze, c("D", 2), c("D", 28))).toBe(4);
  });
  it("measures between different Corridors and Junctions", () => {
    expect(referenceShortestLength(maze, c("A", 4), c("B", 5))).toBe(6 + 5);
    expect(referenceShortestLength(maze, j(1), j(3))).toBe(30);
  });
  it("is 0 for equal Positions and Infinity when unreachable", () => {
    expect(referenceShortestLength(maze, c("A", 3), c("A", 3))).toBe(0);
    expect(referenceShortestLength(maze, j(1), j(9))).toBe(Infinity);
  });
});
