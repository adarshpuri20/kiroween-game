// Shared fixtures for the portal walk unit tests and Property 31 (mazes with wrap links, sim contexts).
import { DEFAULT_CONFIG } from "../../game/config";
import type { SimContext, WoodyState } from "../../game/sim/state";
import { generateMaze } from "../../maze";
import type { Graph } from "../../maze/graph-types";
import type { Maze } from "../../maze/types";
import { buildMazeIndex } from "../../planner/maze-index";
import type { PortalLink, Position } from "../../planner/types";
import { GASLAMP_PRESET } from "../maze/support/gaslamp";
import { lineWithPortal } from "./portal-line-maze";
import { crossWithBothAxes, gridWithWestEastStubs } from "./portal-mazes";

export const OUT: Record<PortalLink["fromSide"], { x: number; y: number }> = {
  north: { x: 0, y: 1 },
  east: { x: 1, y: 0 },
  south: { x: 0, y: -1 },
  west: { x: -1, y: 0 },
};

export function fromGraph(graph: Graph, portals: PortalLink[]): Maze {
  const junctions = [...graph.junctions.values()].map((j) => ({ id: j.id, x: j.x, y: j.y }));
  const corridors = graph.corridors.map((c, i) => ({
    id: `g${i}`,
    from: c.a,
    to: c.b,
    length: c.lengthMm / 1000,
    polyline: c.vertices.map((v): [number, number] => [v.x, v.y]),
  }));
  return {
    generatorVersion: "t", attribution: "t", neighbourhoodId: "t", seed: 0,
    bbox: { south: 0, west: 0, north: 1, east: 1 }, origin: { lat: 0, lon: 0 },
    junctions, corridors, treats: [], powerUps: [], puppyStart: junctions[0]!.id, den: junctions[0]!.id, portals,
  };
}

const generated = generateMaze(GASLAMP_PRESET, 0);
if (!generated.ok) throw new Error("Gaslamp must generate");
export const gaslamp: { value: Maze } = { value: generated.value };
const GRID = gridWithWestEastStubs();
const CROSS = crossWithBothAxes();

export const MAZES: { name: string; maze: Maze }[] = [
  { name: "line", maze: lineWithPortal(true) },
  { name: "grid fixture", maze: fromGraph(GRID.graph, [{ from: 10, to: 11, fromSide: "west", toSide: "east" }]) },
  {
    name: "cross fixture",
    maze: fromGraph(CROSS.graph, [
      { from: 20, to: 21, fromSide: "west", toSide: "east" },
      { from: 22, to: 23, fromSide: "south", toSide: "north" },
    ]),
  },
  { name: "Gaslamp", maze: gaslamp.value },
];

export const ctxOf = (maze: Maze): SimContext => ({ maze, index: buildMazeIndex(maze), config: DEFAULT_CONFIG });
export const J = (junctionId: number): Position => ({ kind: "junction", junctionId });
export const empty = (maze: Maze) => ({
  treatsEaten: maze.treats.map(() => false),
  powerUpsTaken: maze.powerUps.map(() => false),
});

export function atStub(junctionId: number, heading: { x: number; y: number }): WoodyState {
  return { pos: J(junctionId), dir: 1, heading, arrivedBy: null, trail: [] };
}
