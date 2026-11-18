// Small mazes with a wrap link for the planner portal tests.
import type { Maze } from "../../maze/types";

/**
 * Line 1 - 2 - 3 - 4 (corridors A, B, C, 10 m each) with a west-east portal 1 <-> 4 (1 m).
 * Without the portal the far ends are 30 m apart; with it, 1 m.
 */
export function lineWithPortal(withPortal = true): Maze {
  const corridor = (id: string, from: number, to: number, x0: number, x1: number) => ({
    id,
    from,
    to,
    length: 10,
    polyline: [[x0, 0], [x1, 0]] as [number, number][],
  });
  const maze: Maze = {
    generatorVersion: "t",
    attribution: "t",
    neighbourhoodId: "t",
    seed: 0,
    bbox: { south: 0, west: 0, north: 1, east: 1 },
    origin: { lat: 0, lon: 0 },
    junctions: [
      { id: 1, x: 0, y: 0 },
      { id: 2, x: 10, y: 0 },
      { id: 3, x: 20, y: 0 },
      { id: 4, x: 30, y: 0 },
    ],
    corridors: [corridor("A", 1, 2, 0, 10), corridor("B", 2, 3, 10, 20), corridor("C", 3, 4, 20, 30)],
    treats: [],
    powerUps: [],
    puppyStart: 2,
    den: 3,
  };
  if (withPortal) maze.portals = [{ from: 1, to: 4, fromSide: "west", toSide: "east" }];
  return maze;
}
