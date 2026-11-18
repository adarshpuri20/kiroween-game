// characters-feel-world task 8.16 (R4): interpolatedXY never streaks across a wrap. **Validates: Requirement 30**
import { describe, expect, it } from "vitest";
import { interpolatedXY } from "../../../game/render/interpolate";
import type { GameState } from "../../../game/sim/state";
import { positionToXY } from "../../../planner/maze-index";
import type { Position } from "../../../planner/types";
import { ctxOf, J, MAZES } from "../../support/portal-walk-support";
import { createRound } from "../../../game/sim/state";

const lineCase = MAZES[0]!;

function at(state: GameState, pos: Position, mon?: Position): GameState {
  return { ...state, woody: { ...state.woody, pos }, monsters: state.monsters.map((m, i) => (i === 0 && mon ? { ...m, pos: mon } : m)) };
}

describe("interpolatedXY across a wrap", () => {
  const maze = lineCase.maze;
  const ctx = ctxOf(maze);
  const link = maze.portals![0]!;
  const base = createRound(ctx, 0);
  const from = J(link.from);
  const to = J(link.to);
  const a = positionToXY(ctx.index, from);
  const b = positionToXY(ctx.index, to);

  it("fixture: the two ends are more than 20 m apart", () => {
    expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(20);
  });

  it("returns the current position for every alpha when the tick jump is a wrap (Woody and a monster)", () => {
    const prev = at(base, from, from);
    const cur = at(base, to, to);
    for (const alpha of [0, 0.01, 0.25, 0.5, 0.99, 1, 3, -2]) {
      expect(interpolatedXY(ctx.index, prev, cur, "woody", alpha)).toEqual(b);
      expect(interpolatedXY(ctx.index, prev, cur, 0, alpha)).toEqual(b);
    }
  });

  it("still interpolates an ordinary step", () => {
    const prev = at(base, from);
    const mid = interpolatedXY(ctx.index, prev, at(base, from), "woody", 0.5);
    expect(mid).toEqual(a);
    const c = maze.corridors[0]!;
    const p0: Position = { kind: "corridor", corridorId: c.id, distance: 0 };
    const p1: Position = { kind: "corridor", corridorId: c.id, distance: 2 };
    const q0 = positionToXY(ctx.index, p0);
    const q1 = positionToXY(ctx.index, p1);
    const half = interpolatedXY(ctx.index, at(base, p0), at(base, p1), "woody", 0.5);
    expect(half.x).toBeCloseTo((q0.x + q1.x) / 2, 9);
    expect(half.y).toBeCloseTo((q0.y + q1.y) / 2, 9);
  });
});
