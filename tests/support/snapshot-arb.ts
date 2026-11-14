// Synthetic Maze plus a valid World_Snapshot generator for the monster planner tests.
import fc from "fast-check";
import type { Maze } from "../../maze/types";
import type {
  MonsterName,
  MonsterView,
  Personality,
  PlannerParams,
  WorldSnapshot,
} from "../../planner/monster-types";
import { MONSTER_ORDER, PERSONALITY_OF } from "../../planner/monster-types";
import type { Position, Traversal } from "../../planner/types";
import { positionArb, syntheticMazeArb } from "./synthetic-maze";

export const DEFAULT_PARAMS: PlannerParams = {
  chargeRange: 120,
  chargeStopRange: 180,
  lookAhead: 60,
  trailReach: 8,
  wanderEpochBeats: 6,
};

export type SnapshotCase = {
  maze: Maze;
  name: MonsterName;
  personality: Personality;
  self: MonsterView; // the same object as `world.monsters[i]`
  world: WorldSnapshot;
};

/** A Traversal that ends on a Junction, or null (a monster that has not moved yet). */
function lastArb(maze: Maze): fc.Arbitrary<Traversal | null> {
  const step = fc.constantFrom(...maze.corridors).chain((c) =>
    fc.boolean().map(
      (towardEnd): Traversal => ({
        corridorId: c.id,
        fromDistance: towardEnd ? 0 : c.length,
        toDistance: towardEnd ? c.length : 0,
        fromJunction: towardEnd ? c.from : c.to,
        toJunction: towardEnd ? c.to : c.from,
      }),
    ),
  );
  return fc.option(step, { nil: null });
}

function viewArb(maze: Maze, name: MonsterName): fc.Arbitrary<MonsterView> {
  return fc
    .record({
      pos: positionArb(maze),
      mode: fc.constantFrom<"normal" | "frightened">("normal", "frightened"),
      charging: fc.boolean(),
      last: lastArb(maze),
      released: fc.boolean(),
    })
    .map((v): MonsterView => ({
      name,
      pos: v.pos,
      mode: v.mode,
      charging: name === "franky" ? v.charging : false,
      last: v.last,
      released: v.released,
    }));
}

/** A valid snapshot on `maze` for every monster, with the planned monster picked at random. */
export function snapshotCaseArb(maze: Maze): fc.Arbitrary<SnapshotCase> {
  const heading = fc.oneof(
    fc.constant({ x: 0, y: 0 }),
    fc.constantFrom({ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }),
  );
  return fc
    .record({
      monsters: fc.tuple(...MONSTER_ORDER.map((n) => viewArb(maze, n))),
      woodyPos: positionArb(maze),
      dir: fc.constantFrom<1 | -1>(1, -1),
      heading,
      trail: fc.array(positionArb(maze), { maxLength: 8 }),
      seed: fc.integer({ min: 0, max: 0xffffffff }),
      beatIndex: fc.integer({ min: 0, max: 500 }),
      pick: fc.integer({ min: 0, max: MONSTER_ORDER.length - 1 }),
    })
    .map((r): SnapshotCase => {
      const monsters = r.monsters as MonsterView[];
      const name = MONSTER_ORDER[r.pick] as MonsterName;
      const world: WorldSnapshot = {
        neighbourhoodId: maze.neighbourhoodId,
        seed: r.seed,
        beatIndex: r.beatIndex,
        woody: { pos: r.woodyPos, dir: r.dir, heading: r.heading },
        trail: r.trail as Position[],
        monsters,
        params: { ...DEFAULT_PARAMS },
      };
      return { maze, name, personality: PERSONALITY_OF[name], self: monsters[r.pick] as MonsterView, world };
    });
}

/** Synthetic Maze with a valid snapshot on it. */
export const snapshotArb: fc.Arbitrary<SnapshotCase> = syntheticMazeArb.chain(snapshotCaseArb);
