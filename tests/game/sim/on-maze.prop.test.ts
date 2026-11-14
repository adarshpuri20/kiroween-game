// Feature: game-loop, Property 1: Movers stay on the Maze
// **Validates: Requirements 4.1, 4.11, 9.5, 9.8, 18.1**
import fc from "fast-check";
import { describe, it } from "vitest";
import { createRound, type GameState, type SimContext } from "../../../game/sim/state";
import type { Maze } from "../../../maze/types";
import type { MazeIndex } from "../../../planner/maze-index";
import { positionToXY } from "../../../planner/maze-index";
import type { Position, Vec } from "../../../planner/types";
import { gaslampAvailable, gaslampMaze, gaslampName } from "../../support/gaslamp";
import { propConfig } from "../../support/prop-config";
import { deepFreeze, makeCtx, runSim, simEventsArb } from "../../support/sim-run";
import { syntheticMazeArb } from "../../support/synthetic-maze";

const ON_POLYLINE_TOLERANCE = 1e-6; // metres

function distanceToSegment(p: Vec, a: Vec, b: Vec): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

/** Returns a description of what is wrong with `pos`, or null when it is a valid Position on the Maze. */
function problemWith(index: MazeIndex, pos: Position): string | null {
  if (pos.kind === "junction") {
    return index.junctions.has(pos.junctionId) ? null : `unknown junction ${pos.junctionId}`;
  }
  const ic = index.corridors.get(pos.corridorId);
  if (!ic) return `unknown corridor ${pos.corridorId}`;
  const { distance } = pos;
  if (!Number.isFinite(distance) || distance < 0 || distance > ic.corridor.length) {
    return `distance ${distance} outside 0..${ic.corridor.length} on ${pos.corridorId}`;
  }
  const xy = positionToXY(index, pos);
  const pts = ic.corridor.polyline;
  let best = Infinity;
  for (let i = 0; i + 1 < pts.length; i++) {
    const [ax, ay] = pts[i]!;
    const [bx, by] = pts[i + 1]!;
    best = Math.min(best, distanceToSegment(xy, { x: ax, y: ay }, { x: bx, y: by }));
  }
  if (pts.length === 1) best = Math.hypot(xy.x - pts[0]![0], xy.y - pts[0]![1]);
  return best <= ON_POLYLINE_TOLERANCE ? null : `xy off polyline by ${best} m on ${pos.corridorId}`;
}

function checkRun(ctx: SimContext, initial: GameState, events: Parameters<typeof runSim>[2]): void {
  const run = runSim(ctx, initial, events);
  const all = [run.initial, ...run.states];
  all.forEach((s, i) => {
    for (const [who, pos] of [
      ["woody", s.woody.pos],
      ...s.monsters.map((m) => [m.name, m.pos] as const),
    ] as const) {
      const problem = problemWith(ctx.index, pos);
      if (problem !== null) throw new Error(`Tick ${i}: ${who}: ${problem}`);
    }
  });
}

describe("Property 1: Movers stay on the Maze", () => {
  it("holds on synthetic Mazes for any Input_Event sequence", () => {
    fc.assert(
      fc.property(syntheticMazeArb, simEventsArb(), (maze: Maze, events) => {
        const ctx = makeCtx(maze);
        checkRun(ctx, deepFreeze(createRound(ctx, 0)), events);
      }),
      propConfig("Property 1: Movers stay on the Maze (synthetic)"),
    );
  });

  it.skipIf(!gaslampAvailable)(gaslampName("holds on the Gaslamp Maze for any Input_Event sequence"), () => {
    const ctx = makeCtx(gaslampMaze!);
    fc.assert(
      fc.property(simEventsArb(), (events) => {
        checkRun(ctx, deepFreeze(createRound(ctx, 0)), events);
      }),
      propConfig("Property 1: Movers stay on the Maze (Gaslamp)"),
    );
  }, 60000);
});
