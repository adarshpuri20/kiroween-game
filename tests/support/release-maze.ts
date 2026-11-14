// A long straight Maze for release tests: J1 -A(1000)- J2 -B(1000)- J3. Woody starts at J1,
// the Den is J3, so no monster can reach Woody within the first 40 s.
import { DEFAULT_CONFIG, type GameConfig } from "../../game/config";
import { createRound, type GameState, type SimContext } from "../../game/sim/state";
import type { Corridor, Maze } from "../../maze/types";
import { buildMazeIndex } from "../../planner/maze-index";

function corridor(id: string, from: number, to: number, x0: number, x1: number): Corridor {
  return { id, from, to, length: x1 - x0, polyline: [[x0, 0], [x1, 0]] };
}

export function releaseCtx(config: GameConfig = DEFAULT_CONFIG): SimContext {
  const maze: Maze = {
    generatorVersion: "test",
    attribution: "test",
    neighbourhoodId: "release-stage",
    seed: 0,
    bbox: { south: 0, west: 0, north: 1, east: 1 },
    origin: { lat: 0, lon: 0 },
    junctions: [
      { id: 1, x: 0, y: 0 },
      { id: 2, x: 1000, y: 0 },
      { id: 3, x: 2000, y: 0 },
    ],
    corridors: [corridor("A", 1, 2, 0, 1000), corridor("B", 2, 3, 1000, 2000)],
    treats: [{ corridorId: "A", distance: 500 }],
    powerUps: [],
    puppyStart: 1,
    den: 3,
  };
  return { maze, index: buildMazeIndex(maze), config };
}

/** A `playing` state with `grace` Ticks of Grace left and the Release_Clock at 0. */
export function playingRound(ctx: SimContext, grace = 0): GameState {
  const base = createRound(ctx, 0);
  return { ...base, screen: "playing", timers: { ...base.timers, countdown: 0, grace } };
}
