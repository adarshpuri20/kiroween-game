import { describe, expect, it } from "vitest";
import type { Maze } from "../../maze/types";
import { buildMazeIndex } from "../../planner/maze-index";
import type { MonsterView, WorldSnapshot } from "../../planner/monster-types";
import { dracTarget } from "../../planner/personality-drac";
import type { Position, Vec } from "../../planner/types";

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

const self: MonsterView = {
  name: "drac",
  pos: { kind: "junction", junctionId: 1 },
  mode: "normal",
  charging: false,
  last: null,
  released: true,
};

function world(pos: Position, dir: 1 | -1, heading: Vec): WorldSnapshot {
  return {
    neighbourhoodId: "t",
    seed: 1,
    beatIndex: 0,
    woody: { pos, dir, heading },
    trail: [],
    monsters: [self],
    params: { chargeRange: 120, chargeStopRange: 180, lookAhead: 60, trailReach: 8, wanderEpochBeats: 6 },
  };
}
const onS = (distance: number): Position => ({ kind: "corridor", corridorId: "S", distance });
const east = { x: 1, y: 0 };

function run(w: WorldSnapshot) {
  const r = dracTarget(index, self, w);
  if (!r.ok) throw new Error("planner error");
  return r.value;
}

describe("dracTarget", () => {
  it("targets Woody's next Junction when it is within 60 m", () => {
    const r = run(world(onS(50), 1, east));
    expect(r).toEqual({
      target: { kind: "junction", junctionId: 2 },
      intentKind: "cutting",
      charging: false,
      labelJunction: 2,
    });
  });

  it("targets the Position 60 m ahead on a longer block", () => {
    const r = run(world(onS(10), 1, east));
    expect(r.target).toEqual({ kind: "corridor", corridorId: "S", distance: 70 });
    expect(r.labelJunction).toBe(2);
    expect(r.intentKind).toBe("cutting");
  });

  it("targets Woody's Position on a zero Heading", () => {
    const w = world(onS(10), 1, { x: 0, y: 0 });
    const r = run(w);
    expect(r.target).toEqual(onS(10));
    expect(r.intentKind).toBe("cutting");
  });

  it("returns an invalid-snapshot error for an unknown Woody Position", () => {
    const r = dracTarget(index, self, world({ kind: "junction", junctionId: 99 }, 1, east));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.kind).toBe("invalid-snapshot");
  });
});
