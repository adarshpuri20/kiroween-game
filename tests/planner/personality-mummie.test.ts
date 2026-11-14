import { describe, expect, it } from "vitest";
import type { Maze } from "../../maze/types";
import { buildMazeIndex } from "../../planner/maze-index";
import type { MonsterName, MonsterView, WorldSnapshot } from "../../planner/monster-types";
import { MONSTER_ORDER } from "../../planner/monster-types";
import { planMummieTarget } from "../../planner/personality-mummie";
import type { Position } from "../../planner/types";

// Star around Junction 2: A 1-2, B 2-3, C 2-4, D 2-5 (dead end at 5), E 3-6. All 100 m.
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
    { id: 4, x: 100, y: 100 },
    { id: 5, x: 100, y: -100 },
    { id: 6, x: 300, y: 0 },
  ],
  corridors: [
    { id: "A", from: 1, to: 2, length: 100, polyline: [[0, 0], [100, 0]] },
    { id: "B", from: 2, to: 3, length: 100, polyline: [[100, 0], [200, 0]] },
    { id: "C", from: 2, to: 4, length: 100, polyline: [[100, 0], [100, 100]] },
    { id: "D", from: 2, to: 5, length: 100, polyline: [[100, 0], [100, -100]] },
    { id: "E", from: 3, to: 6, length: 100, polyline: [[200, 0], [300, 0]] },
  ],
  treats: [],
  powerUps: [],
  puppyStart: 1,
  den: 2,
};
const index = buildMazeIndex(maze);
const at = (junctionId: number): Position => ({ kind: "junction", junctionId });

function world(
  woodyPos: Position,
  dir: 1 | -1,
  where: Partial<Record<MonsterName, { pos: Position; released?: boolean }>>,
): WorldSnapshot {
  const monsters: MonsterView[] = MONSTER_ORDER.map((name) => ({
    name,
    pos: where[name]?.pos ?? at(2),
    mode: "normal",
    charging: false,
    last: null,
    released: where[name]?.released ?? true,
  }));
  return {
    neighbourhoodId: "t",
    seed: 1,
    beatIndex: 0,
    woody: { pos: woodyPos, dir, heading: { x: 1, y: 0 } },
    trail: [],
    monsters,
    params: { chargeRange: 120, chargeStopRange: 180, lookAhead: 60, trailReach: 8, wanderEpochBeats: 6 },
  };
}

const onA: Position = { kind: "corridor", corridorId: "A", distance: 40 };
const mummie = (w: WorldSnapshot) => w.monsters[2] as MonsterView;
const run = (w: WorldSnapshot) => {
  const r = planMummieTarget(index, mummie(w), w);
  if (!r.ok) throw new Error("planner error");
  return r.value;
};

describe("planMummieTarget", () => {
  it("picks the adjacent Junction farthest from the nearest other monster", () => {
    // Wolfy at 6: distances 3 -> 100, 4 -> 300, 5 -> 300. Junction 1 is where Woody comes from.
    const w = world(onA, 1, { wolfy: { pos: at(6) }, drac: { pos: at(6) }, franky: { pos: at(6) } });
    const r = run(w);
    expect(r.target).toEqual(at(4)); // 4 and 5 tie, smaller ID wins
    expect(r.intentKind).toBe("blocking");
  });

  it("scores by the nearest monster, not the average", () => {
    const w = world(onA, 1, { wolfy: { pos: at(6) }, drac: { pos: at(4) }, franky: { pos: at(6) } });
    expect(run(w).target).toEqual(at(5)); // min: 3 -> 100, 4 -> 0, 5 -> 200
  });

  it("ignores monsters that are not released", () => {
    const w = world(onA, 1, { wolfy: { pos: at(6) }, drac: { pos: at(4), released: false }, franky: { pos: at(6) } });
    expect(run(w).target).toEqual(at(4));
  });

  it("never picks the Junction Woody comes from", () => {
    // Woody heads back along A (dir -1): next Junction 1, comes from 2; 1 has no other neighbour.
    expect(run(world(onA, -1, { wolfy: { pos: at(6) } })).target).toEqual(at(1));
    // Heading to 2 from 1: 1 is excluded even though it is far from Wolfy at 3.
    const w = world(onA, 1, { wolfy: { pos: at(3) }, drac: { pos: at(3) }, franky: { pos: at(3) } });
    expect(run(w).target).toEqual(at(4)); // 3 -> 0, 4 -> 200, 5 -> 200, tie goes to 4
  });

  it("uses Woody's next Junction when there is no other neighbour (dead-end side)", () => {
    const onD: Position = { kind: "corridor", corridorId: "D", distance: 30 };
    expect(run(world(onD, 1, { wolfy: { pos: at(6) } })).target).toEqual(at(5));
  });

  it("breaks ties to the smaller Junction_ID when no other monster is released", () => {
    const w = world(onA, 1, {
      wolfy: { pos: at(6), released: false },
      drac: { pos: at(6), released: false },
      franky: { pos: at(6), released: false },
    });
    expect(run(w).target).toEqual(at(3));
  });

  it("returns an error for an unknown Woody position", () => {
    const w = world(at(99), 1, {});
    expect(planMummieTarget(index, mummie(w), w).ok).toBe(false);
  });
});
