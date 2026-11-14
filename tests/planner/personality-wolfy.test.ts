import { describe, expect, it } from "vitest";
import type { Maze } from "../../maze/types";
import { buildMazeIndex } from "../../planner/maze-index";
import type { MonsterView, PlannerParams, WorldSnapshot } from "../../planner/monster-types";
import { wolfyTarget } from "../../planner/personality-wolfy";
import type { Position } from "../../planner/types";

// A straight street: Junction 1 (0 m), 2 (100 m), 3 (200 m). Corridors S: 1-2, T: 2-3.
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
    { id: 3, x: 200, y: 0 },
  ],
  corridors: [
    { id: "S", from: 1, to: 2, length: 100, polyline: [[0, 0], [100, 0]] },
    { id: "T", from: 2, to: 3, length: 100, polyline: [[100, 0], [200, 0]] },
  ],
  treats: [],
  powerUps: [],
  puppyStart: 1,
  den: 2,
};
const index = buildMazeIndex(maze);

const params: PlannerParams = {
  chargeRange: 120,
  chargeStopRange: 180,
  lookAhead: 60,
  trailReach: 8,
  wanderEpochBeats: 6,
};
const onS = (distance: number): Position => ({ kind: "corridor", corridorId: "S", distance });
const onT = (distance: number): Position => ({ kind: "corridor", corridorId: "T", distance });

const wolfy = (pos: Position): MonsterView => ({
  name: "wolfy",
  pos,
  mode: "normal",
  charging: false,
  last: null,
  released: true,
});

function world(woodyPos: Position, trail: Position[]): WorldSnapshot {
  return {
    neighbourhoodId: "t",
    seed: 1,
    beatIndex: 0,
    woody: { pos: woodyPos, dir: 1, heading: { x: 1, y: 0 } },
    trail,
    monsters: [],
    params,
  };
}

function target(self: Position, w: WorldSnapshot) {
  const r = wolfyTarget(index, wolfy(self), w);
  if (!r.ok) throw new Error("planner error");
  return r.value;
}

describe("wolfyTarget", () => {
  it("heads for the trail, not Woody's current Position", () => {
    const trail = [onS(50), onS(80)];
    const r = target(onS(10), world(onT(50), trail));
    expect(r.target).toEqual(onS(50));
    expect(r.intentKind).toBe("following");
    expect(r.charging).toBe(false);
  });

  it("skips trail points within 8 m and takes the oldest one still ahead", () => {
    const trail = [onS(14), onS(18), onS(40), onS(60)];
    // 14 is 4 m away and 18 is exactly 8 m away (not farther): both skipped.
    expect(target(onS(10), world(onT(50), trail)).target).toEqual(onS(40));
  });

  it("goes to Woody when the trail is empty", () => {
    expect(target(onS(10), world(onT(50), [])).target).toEqual(onT(50));
  });

  it("goes to Woody when Wolfy has reached the end of the trail", () => {
    const trail = [onS(12), onS(15), onS(17)];
    expect(target(onS(10), world(onT(50), trail)).target).toEqual(onT(50));
  });

  it("returns an error for an unknown trail reference", () => {
    const bad: Position = { kind: "junction", junctionId: 99 };
    expect(wolfyTarget(index, wolfy(onS(10)), world(onT(50), [bad])).ok).toBe(false);
  });
});
