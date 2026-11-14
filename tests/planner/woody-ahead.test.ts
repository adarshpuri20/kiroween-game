import { describe, expect, it } from "vitest";
import type { Maze } from "../../maze/types";
import { buildMazeIndex } from "../../planner/maze-index";
import type { Position } from "../../planner/types";
import { lookAheadTarget, nextJunctionAhead } from "../../planner/woody-ahead";

// Junction 1 (0,0), 2 (100,0), 3 (130,0). Corridor S: 1-2 (100 m), Corridor T: 2-3 (30 m).
const maze: Maze = {
  generatorVersion: "t",
  attribution: "",
  neighbourhoodId: "t",
  seed: 0,
  bbox: { south: 0, west: 0, north: 1, east: 1 },
  origin: { lat: 0, lon: 0 },
  junctions: [
    { id: 1, x: 0, y: 0 },
    { id: 2, x: 100, y: 0 },
    { id: 3, x: 130, y: 0 },
  ],
  corridors: [
    { id: "S", from: 1, to: 2, length: 100, polyline: [[0, 0], [100, 0]] },
    { id: "T", from: 2, to: 3, length: 30, polyline: [[100, 0], [130, 0]] },
  ],
  treats: [],
  powerUps: [],
  puppyStart: 1,
  den: 2,
};
const index = buildMazeIndex(maze);
const heading = { x: 1, y: 0 };
const woody = (pos: Position, dir: 1 | -1) => ({ pos, dir, heading });
const onS = (distance: number): Position => ({ kind: "corridor", corridorId: "S", distance });

describe("nextJunctionAhead", () => {
  it("is the end Junction when travelling forwards", () => {
    expect(nextJunctionAhead(index, woody(onS(30), 1))).toEqual({ junctionId: 2, distance: 70 });
  });

  it("is the start Junction when travelling backwards", () => {
    expect(nextJunctionAhead(index, woody(onS(30), -1))).toEqual({ junctionId: 1, distance: 30 });
  });

  it("is the Junction itself when Woody stands on one", () => {
    const at2: Position = { kind: "junction", junctionId: 2 };
    expect(nextJunctionAhead(index, woody(at2, 1))).toEqual({ junctionId: 2, distance: 0 });
  });

  it("returns null for an unknown reference", () => {
    expect(nextJunctionAhead(index, woody({ kind: "junction", junctionId: 99 }, 1))).toBeNull();
    expect(nextJunctionAhead(index, woody({ kind: "corridor", corridorId: "Z", distance: 1 }, 1))).toBeNull();
  });
});

describe("lookAheadTarget", () => {
  it("targets J1 when it is within the look-ahead distance", () => {
    const r = lookAheadTarget(index, woody(onS(50), 1), 60);
    expect(r).toEqual({ target: { kind: "junction", junctionId: 2 }, anchor: 2 });
  });

  it("targets J1 when it is exactly the look-ahead distance away", () => {
    const r = lookAheadTarget(index, woody(onS(40), 1), 60);
    expect(r?.target).toEqual({ kind: "junction", junctionId: 2 });
  });

  it("targets the Junction itself when Woody stands on it", () => {
    const at2: Position = { kind: "junction", junctionId: 2 };
    expect(lookAheadTarget(index, woody(at2, -1), 60)).toEqual({ target: at2, anchor: 2 });
  });

  it("gives the Position exactly 60 m ahead on a longer block, forwards", () => {
    const r = lookAheadTarget(index, woody(onS(10), 1), 60);
    expect(r?.target).toEqual({ kind: "corridor", corridorId: "S", distance: 70 });
  });

  it("gives the Position exactly 60 m ahead on a longer block, backwards", () => {
    const r = lookAheadTarget(index, woody(onS(90), -1), 60);
    expect(r?.target).toEqual({ kind: "corridor", corridorId: "S", distance: 30 });
  });

  it("anchors the label of a Corridor Position on J1", () => {
    expect(lookAheadTarget(index, woody(onS(10), 1), 60)?.anchor).toBe(2);
    expect(lookAheadTarget(index, woody(onS(90), -1), 60)?.anchor).toBe(1);
  });
});
