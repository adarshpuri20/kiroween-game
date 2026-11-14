// Deterministic Actor placement for the Greyscale_Test (visual-pipeline-characters task 6.4, Requirement 18.4).
// A junction cell is a Maze junction with three or more corridors. A straight cell is the midpoint of a long
// corridor whose polyline is a straight line (two collinear neighbours). Cells come in Maze id order; variant 0
// takes the first of each kind and variant k > 0 takes a seeded pick, so the same Maze and seed give the same cells.
import { hash32 } from "../../game/render3d/prng";
import type { Maze } from "../../maze/types";
import { buildMazeIndex, positionToXY } from "../../planner/maze-index";
import type { Position } from "../../planner/types";

export type CellKind = "junction" | "straight";
export type Cell = { kind: CellKind; position: Position; x: number; y: number };
export type ActorName = "woody" | "wolfy" | "drac" | "mummie" | "franky";
export const ACTOR_NAMES: readonly ActorName[] = ["woody", "wolfy", "drac", "mummie", "franky"];

/** Shortest corridor used as a straight cell, and the least distance between two placed Actors (metres). */
export const MIN_STRAIGHT_M = 30;
export const MIN_SEPARATION_M = 60;
/** Largest distance of a polyline point from the chord of its corridor for the corridor to count as straight. */
const STRAIGHT_TOLERANCE_M = 0.5;

function isStraight(polyline: readonly (readonly [number, number])[]): boolean {
  const a = polyline[0]!, b = polyline[polyline.length - 1]!;
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (!(len > 0)) return false;
  return polyline.every((p) => Math.abs((p[0] - a[0]) * (b[1] - a[1]) - (p[1] - a[1]) * (b[0] - a[0])) / len <= STRAIGHT_TOLERANCE_M);
}

export function listCells(maze: Maze): { junctions: Cell[]; straights: Cell[] } {
  const index = buildMazeIndex(maze);
  const junctions: Cell[] = [];
  for (const j of [...maze.junctions].sort((p, q) => p.id - q.id)) {
    if ((index.incident.get(j.id)?.length ?? 0) < 3) continue;
    junctions.push({ kind: "junction", position: { kind: "junction", junctionId: j.id }, x: j.x, y: j.y });
  }
  const straights: Cell[] = [];
  for (const c of [...maze.corridors].sort((p, q) => (p.id < q.id ? -1 : p.id > q.id ? 1 : 0))) {
    if (c.length < MIN_STRAIGHT_M || !isStraight(c.polyline)) continue;
    const position: Position = { kind: "corridor", corridorId: c.id, distance: c.length / 2 };
    const xy = positionToXY(index, position);
    straights.push({ kind: "straight", position, x: xy.x, y: xy.y });
  }
  return { junctions, straights };
}

/** Variant 0 is the first cell of the list; any other variant is a seeded pick. Throws when the list is empty. */
export function pickCell(cells: readonly Cell[], variant: number, seed: number): Cell {
  if (cells.length === 0) throw new Error("no cell of this kind in the Maze");
  return cells[variant === 0 ? 0 : hash32(seed, variant) % cells.length]!;
}

const apart = (a: Cell, b: Cell): number => Math.hypot(a.x - b.x, a.y - b.y);

/**
 * Cells for all five Actors. `subject` stands on a cell of `kind` (see `pickCell`); the other four take the first
 * cells, in list order starting at a seeded offset, that are at least MIN_SEPARATION_M from every Actor placed so
 * far. If the Maze is too small for that, the farthest remaining cell is used.
 */
export function placeActors(maze: Maze, subject: ActorName, kind: CellKind, variant: number): Record<ActorName, Cell> {
  const { junctions, straights } = listCells(maze);
  const seed = maze.seed;
  const own = pickCell(kind === "junction" ? junctions : straights, variant, seed);
  const pool = [...straights, ...junctions];
  const start = pool.length > 0 ? hash32(seed, 1000 + variant) % pool.length : 0;
  const placed: Cell[] = [own];
  const out = { [subject]: own } as Record<ActorName, Cell>;
  for (const name of ACTOR_NAMES) {
    if (name === subject) continue;
    const ordered = pool.map((_, i) => pool[(start + i) % pool.length]!);
    const far = ordered.find((c) => placed.every((p) => apart(c, p) >= MIN_SEPARATION_M));
    const pick = far ?? [...ordered].sort((a, b) => Math.min(...placed.map((p) => apart(b, p))) - Math.min(...placed.map((p) => apart(a, p))))[0] ?? own;
    out[name] = pick;
    placed.push(pick);
  }
  return out;
}
