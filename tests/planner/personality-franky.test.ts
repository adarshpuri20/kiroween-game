import { describe, expect, it } from "vitest";
import type { Maze } from "../../maze/types";
import { buildMazeIndex } from "../../planner/maze-index";
import type { MonsterView, PlannerParams, WorldSnapshot } from "../../planner/monster-types";
import { frankyTarget } from "../../planner/personality-franky";
import type { Position } from "../../planner/types";

// A straight street: Junctions 1..6 at 0, 100, ..., 500 m.
const maze: Maze = {
  generatorVersion: "t",
  attribution: "",
  neighbourhoodId: "t",
  seed: 0,
  bbox: { south: 0, west: 0, north: 1, east: 1 },
  origin: { lat: 0, lon: 0 },
  junctions: [1, 2, 3, 4, 5, 6].map((id) => ({ id, x: (id - 1) * 100, y: 0 })),
  corridors: [1, 2, 3, 4, 5].map((id) => ({
    id: `C${id}`,
    from: id,
    to: id + 1,
    length: 100,
    polyline: [[(id - 1) * 100, 0], [id * 100, 0]] as [number, number][],
  })),
  treats: [],
  powerUps: [],
  puppyStart: 1,
  den: 1,
};
const index = buildMazeIndex(maze);
const params: PlannerParams = {
  chargeRange: 120,
  chargeStopRange: 180,
  lookAhead: 60,
  trailReach: 8,
  wanderEpochBeats: 6,
};
const at = (junctionId: number): Position => ({ kind: "junction", junctionId });
const onStreet = (metres: number): Position => {
  const k = Math.min(4, Math.floor(metres / 100));
  const distance = metres - k * 100;
  return distance === 0 ? at(k + 1) : { kind: "corridor", corridorId: `C${k + 1}`, distance };
};

function run(woodyAt: number, charging: boolean, beatIndex = 0) {
  const self: MonsterView = {
    name: "franky",
    pos: at(1),
    mode: "normal",
    charging,
    last: null,
    released: true,
  };
  const world: WorldSnapshot = {
    neighbourhoodId: "t",
    seed: 7,
    beatIndex,
    woody: { pos: onStreet(woodyAt), dir: 1, heading: { x: 1, y: 0 } },
    trail: [],
    monsters: [self],
    params,
  };
  const r = frankyTarget(index, self, world);
  if (!r.ok) throw new Error("planner error");
  return r.value;
}

describe("frankyTarget", () => {
  it("wanders when Woody is beyond the charge range", () => {
    const r = run(300, false);
    expect(r.intentKind).toBe("wandering");
    expect(r.charging).toBe(false);
    expect(r.target.kind).toBe("junction");
  });

  it("charges at Woody within the charge range", () => {
    const r = run(100, false);
    expect(r).toEqual({ target: onStreet(100), intentKind: "charging", charging: true });
  });

  it("charges exactly at the charge range", () => {
    expect(run(120, false).charging).toBe(true);
  });

  it("keeps charging between 120 m and 180 m, but does not start there", () => {
    expect(run(150, true).charging).toBe(true);
    expect(run(150, false).charging).toBe(false);
  });

  it("wanders again beyond 180 m", () => {
    const r = run(200, true);
    expect(r.charging).toBe(false);
    expect(r.intentKind).toBe("wandering");
  });

  it("picks the same wander target on repeat runs and for different Woody positions", () => {
    expect(run(300, false)).toEqual(run(300, false));
    expect(run(300, false).target).toEqual(run(500, false).target);
  });

  it("keeps the wander target within an epoch", () => {
    const first = run(300, false, 0).target;
    for (let beat = 1; beat < 6; beat++) expect(run(300, false, beat).target).toEqual(first);
  });
});
