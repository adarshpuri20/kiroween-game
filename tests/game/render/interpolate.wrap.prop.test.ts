// Feature: characters-feel-world, Property 34: no interpolation across a wrap (task 8.18).
// **Validates: Requirements 30.1, 30.4**
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { interpolatedXY } from "../../../game/render/interpolate";
import { createRound, type GameState } from "../../../game/sim/state";
import { PORTAL_MIN_SEPARATION_M } from "../../../maze/portals";
import { positionToXY } from "../../../planner/maze-index";
import type { Position } from "../../../planner/types";
import { propConfig } from "../../support/prop-config";
import { ctxOf, J, MAZES } from "../../support/portal-walk-support";

const KEY = "Feature: characters-feel-world, Property 34: no interpolation across a wrap";
const THRESHOLD_M = 20;
const pick = fc.nat({ max: 100000 });

/** The formula before this spec: plain clamped linear interpolation. */
function oldInterpolate(a: { x: number; y: number }, b: { x: number; y: number }, alpha: number) {
  const t = Math.min(1, Math.max(0, alpha));
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

function randomPos(maze: (typeof MAZES)[number]["maze"], n: number, frac: number): Position {
  if (n % 2 === 0 || maze.corridors.length === 0) {
    return J(maze.junctions[n % maze.junctions.length]!.id);
  }
  const c = maze.corridors[n % maze.corridors.length]!;
  return { kind: "corridor", corridorId: c.id, distance: c.length * frac };
}

function withPositions(base: GameState, w: Position, m: Position[]): GameState {
  return { ...base, woody: { ...base.woody, pos: w }, monsters: base.monsters.map((x, i) => ({ ...x, pos: m[i] ?? x.pos })) };
}

describe("Property 34: no interpolation across a wrap", () => {
  const frac = fc.double({ min: 0, max: 1, noNaN: true });
  const alpha = fc.double({ min: 0, max: 1, noNaN: true });

  it("jumps over 20 m return the current position; shorter steps use the old linear formula", () => {
    let over = 0;
    let under = 0;
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: MAZES.length - 1 }),
        fc.array(fc.tuple(pick, frac, pick, frac), { minLength: 5, maxLength: 5 }),
        alpha,
        (mi, raw, a) => {
          const { maze } = MAZES[mi]!;
          const ctx = ctxOf(maze);
          const base = createRound(ctx, 0);
          const prevP = raw.map(([n, f]) => randomPos(maze, n, f));
          const curP = raw.map(([, , n, f]) => randomPos(maze, n, f));
          const prev = withPositions(base, prevP[0]!, prevP.slice(1));
          const cur = withPositions(base, curP[0]!, curP.slice(1));
          const actors: ("woody" | number)[] = ["woody", ...cur.monsters.map((_, i) => i)];
          for (const who of actors) {
            const pi = who === "woody" ? 0 : who + 1;
            const p = positionToXY(ctx.index, prevP[pi] ?? prev.monsters[who as number]!.pos);
            const c = positionToXY(ctx.index, curP[pi] ?? cur.monsters[who as number]!.pos);
            const out = interpolatedXY(ctx.index, prev, cur, who, a);
            if (Math.hypot(c.x - p.x, c.y - p.y) > THRESHOLD_M) {
              over++;
              expect(out).toEqual(c);
            } else {
              under++;
              expect(out).toEqual(oldInterpolate(p, c, a));
            }
          }
        },
      ),
      propConfig(KEY),
    );
    expect(over).toBeGreaterThan(0);
    expect(under).toBeGreaterThan(0);
  });

  it("a different resetEpoch always returns the current position", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: MAZES.length - 1 }),
        pick, frac, pick, frac, alpha,
        (mi, n1, f1, n2, f2, a) => {
          const { maze } = MAZES[mi]!;
          const ctx = ctxOf(maze);
          const base = createRound(ctx, 0);
          const prev = withPositions(base, randomPos(maze, n1, f1), []);
          const cur = { ...withPositions(base, randomPos(maze, n2, f2), []), resetEpoch: prev.resetEpoch + 1 };
          expect(interpolatedXY(ctx.index, prev, cur, "woody", a)).toEqual(positionToXY(ctx.index, cur.woody.pos));
        },
      ),
      propConfig(KEY),
    );
  });

  it("every portal pair is at least PORTAL_MIN_SEPARATION_M apart, so a real wrap exceeds 20 m", () => {
    let pairs = 0;
    for (const { name, maze } of MAZES) {
      const index = ctxOf(maze).index;
      for (const link of maze.portals ?? []) {
        pairs++;
        const a = positionToXY(index, J(link.from));
        const b = positionToXY(index, J(link.to));
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        expect(d, name).toBeGreaterThan(THRESHOLD_M);
        if (name === "Gaslamp") expect(d).toBeGreaterThanOrEqual(PORTAL_MIN_SEPARATION_M);
      }
    }
    expect(pairs).toBeGreaterThan(0);
  });
});
