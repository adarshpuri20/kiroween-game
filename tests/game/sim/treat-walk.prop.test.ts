// Feature: characters-feel-world, Property 25: Walking a street eats every bone on it
// (task 7.1 calls this "Property 22"; design.md numbers it 25. Properties 22 and 23 are the lane-paint ones.)
// **Validates: Requirements 25.2, 25.5**
//
// Sim level only. No production code is touched. This is the confirmation step of design P2: if it passes, causes 1 to 3
// and 7 of the investigation (docs/p2-bones-investigation.md) are ruled out.
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG } from "../../../game/config";
import { applyEvents } from "../../../game/sim/apply-events";
import { nearestArrows, toScreen } from "../../../game/sim/compass";
import { type Dir, dirVector } from "../../../game/sim/events";
import { createRound, type GameState, type SimContext, type WoodyState } from "../../../game/sim/state";
import { advanceWoody } from "../../../game/sim/woody";
import type { Corridor, Maze } from "../../../maze/types";
import { headingAt } from "../../../planner/geometry";
import { buildMazeIndex } from "../../../planner/maze-index";
import { generatedMazeArb, otherMazes } from "../../support/generated-mazes";
import { gaslampAvailable, gaslampMaze, gaslampName } from "../../support/gaslamp";
import { propConfig } from "../../support/prop-config";
import { syntheticMazeArb } from "../../support/synthetic-maze";

const makeCtx = (maze: Maze): SimContext => ({ maze, index: buildMazeIndex(maze), config: DEFAULT_CONFIG });
const PROP = "Feature: characters-feel-world, Property 25: walking a street eats every bone on it";

/** Splits `total` into per-tick budgets proportional to `weights`; the last one takes the remainder so they sum to `total`. */
function split(total: number, weights: readonly number[]): number[] {
  const sum = weights.reduce((a, b) => a + b, 0);
  const out: number[] = [];
  let used = 0;
  for (let i = 0; i < weights.length - 1; i++) {
    const b = (weights[i]! / sum) * total;
    out.push(b);
    used += b;
  }
  out.push(Math.max(0, total - used));
  return out;
}

type Walk = { woody: WoodyState; eaten: readonly boolean[] };

function walk(ctx: SimContext, from: Walk, budgets: readonly number[]): Walk {
  let { woody, eaten } = from;
  for (const budget of budgets) {
    const r = advanceWoody(
      { woody, input: null, treatsEaten: eaten, powerUpsTaken: ctx.maze.powerUps.map(() => false) },
      ctx,
      budget,
    );
    woody = r.woody;
    eaten = r.treatsEaten;
  }
  return { woody, eaten };
}

const woodyAt = (c: Corridor, distance: number, dir: 1 | -1): WoodyState => ({
  pos: { kind: "corridor", corridorId: c.id, distance },
  dir,
  heading: headingAt(c, distance, dir),
  arrivedBy: null,
  trail: [],
});

/** Indexes of the treats of `c` whose distance lies in the closed interval [lo, hi]. */
function treatsBetween(maze: Maze, c: Corridor, lo: number, hi: number): number[] {
  const out: number[] = [];
  maze.treats.forEach((t, i) => {
    if (t.corridorId === c.id && t.distance >= lo && t.distance <= hi) out.push(i);
  });
  return out;
}

/** The arrow key that reverses a heading: the one nearest straight back as seen on screen (the screen compass). */
function reverseKey(heading: { x: number; y: number }): Dir {
  const scale = DEFAULT_CONFIG.compassNorthScale;
  if (scale !== null) return nearestArrows(toScreen({ x: -heading.x, y: -heading.y }, scale))[0]!;
  const keys: Dir[] = ["up", "down", "left", "right"];
  return keys.reduce((best, k) => {
    const d = (v: { x: number; y: number }) => v.x * heading.x + v.y * heading.y;
    return d(dirVector(k)) < d(dirVector(best)) ? k : best;
  });
}

const weightsArb = fc.array(fc.double({ min: 0.01, max: 1, noNaN: true }), { minLength: 1, maxLength: 40 });

/** Case 1: start next to one end, walk the whole length in per-tick pieces, every bone on the corridor is eaten. */
function fullWalkMisses(ctx: SimContext, c: Corridor, forward: boolean, weights: readonly number[]): number[] {
  const start = forward ? 0 : c.length;
  const dir: 1 | -1 = forward ? 1 : -1;
  const eaten0 = ctx.maze.treats.map(() => false);
  const end = walk(ctx, { woody: woodyAt(c, start, dir), eaten: eaten0 }, split(c.length, weights));
  return treatsBetween(ctx.maze, c, 0, c.length).filter((i) => end.eaten[i] !== true);
}

type Reversal = { fs: number; fm: number; forward: boolean; weights: readonly number[] };
const reversalArb: fc.Arbitrary<Reversal> = fc.record({
  fs: fc.double({ min: 0.01, max: 0.99, noNaN: true }),
  fm: fc.double({ min: 0.001, max: 0.999, noNaN: true }),
  forward: fc.boolean(),
  weights: weightsArb,
});

/** Case 2: start mid-corridor, move, reverse through applyEvents, walk back to the far end. Returns the uneaten treats in between. */
function reversalMisses(ctx: SimContext, c: Corridor, r: Reversal): { misses: number[]; reversed: boolean } {
  const dir: 1 | -1 = r.forward ? 1 : -1;
  const start = c.length * r.fs;
  const remaining = dir > 0 ? c.length - start : start;
  const leg1 = walk(ctx, { woody: woodyAt(c, start, dir), eaten: ctx.maze.treats.map(() => false) }, [remaining * r.fm]);
  const here = leg1.woody;
  if (here.pos.kind !== "corridor") return { misses: [], reversed: true }; // cannot happen: fm < 1
  const base: GameState = { ...createRound(ctx, 0), screen: "playing", woody: here, treatsEaten: leg1.eaten };
  const turned = applyEvents(base, ctx, [{ type: "dir", dir: reverseKey(here.heading) }]);
  const reversed = turned.woody.dir === -dir;
  const farEnd = dir > 0 ? 0 : c.length;
  const back = Math.abs(here.pos.distance - farEnd);
  const end = walk(ctx, { woody: turned.woody, eaten: turned.treatsEaten }, split(back, r.weights));
  const lo = Math.min(here.pos.distance, farEnd);
  const hi = Math.max(here.pos.distance, farEnd);
  return { misses: treatsBetween(ctx.maze, c, lo, hi).filter((i) => end.eaten[i] !== true), reversed };
}

const withTreats = (m: Maze): Corridor[] => m.corridors.filter((c) => m.treats.some((t) => t.corridorId === c.id));

describe("Property 25: walking a street eats every bone on it", () => {
  it.skipIf(!gaslampAvailable)(gaslampName("Gaslamp: every corridor, both directions, every bone eaten"), () => {
    const maze = gaslampMaze!;
    const ctx = makeCtx(maze);
    const corridors = withTreats(maze);
    expect(corridors.length).toBeGreaterThan(0);
    fc.assert(
      fc.property(weightsArb, (weights) => {
        for (const c of corridors) {
          for (const forward of [true, false]) {
            if (fullWalkMisses(ctx, c, forward, weights).length > 0) return false;
          }
        }
        return true;
      }),
      propConfig(`${PROP} (Gaslamp, full walk)`),
    );
  });

  it.skipIf(!gaslampAvailable)(gaslampName("Gaslamp: after a reversal every bone back to the far end is eaten"), () => {
    const ctx = makeCtx(gaslampMaze!);
    const corridors = withTreats(gaslampMaze!);
    fc.assert(
      fc.property(reversalArb, (r) => {
        for (const c of corridors) {
          const out = reversalMisses(ctx, c, r);
          if (!out.reversed || out.misses.length > 0) return false;
        }
        return true;
      }),
      propConfig(`${PROP} (Gaslamp, reversal)`),
    );
  });

  it("synthetic mazes: full walk eats every bone, either direction", () => {
    fc.assert(
      fc.property(syntheticMazeArb, fc.nat(), fc.boolean(), weightsArb, (maze, pick, forward, weights) => {
        const corridors = withTreats(maze);
        if (corridors.length === 0) return true;
        const c = corridors[pick % corridors.length]!;
        return fullWalkMisses(makeCtx(maze), c, forward, weights).length === 0;
      }),
      propConfig(`${PROP} (synthetic, full walk)`),
    );
  });

  it("synthetic mazes: after a reversal every bone back to the far end is eaten", () => {
    fc.assert(
      fc.property(syntheticMazeArb, fc.nat(), reversalArb, (maze, pick, r) => {
        const corridors = withTreats(maze);
        if (corridors.length === 0) return true;
        const out = reversalMisses(makeCtx(maze), corridors[pick % corridors.length]!, r);
        return out.reversed && out.misses.length === 0;
      }),
      propConfig(`${PROP} (synthetic, reversal)`),
    );
  });

  // Post-shadow mazes: built by generateMaze, so the shadow rule (task 7.2) has removed the bones of shadowed corridors.
  it("generated (post-shadow) mazes: full walk eats every bone, either direction", () => {
    fc.assert(
      fc.property(generatedMazeArb, fc.nat(), fc.boolean(), weightsArb, (maze, pick, forward, weights) => {
        const corridors = withTreats(maze);
        if (corridors.length === 0) return true;
        return fullWalkMisses(makeCtx(maze), corridors[pick % corridors.length]!, forward, weights).length === 0;
      }),
      propConfig(`${PROP} (generated, full walk)`),
    );
  });

  it("generated (post-shadow) mazes: after a reversal every bone back to the far end is eaten", () => {
    fc.assert(
      fc.property(generatedMazeArb, fc.nat(), reversalArb, (maze, pick, r) => {
        const corridors = withTreats(maze);
        if (corridors.length === 0) return true;
        const out = reversalMisses(makeCtx(maze), corridors[pick % corridors.length]!, r);
        return out.reversed && out.misses.length === 0;
      }),
      propConfig(`${PROP} (generated, reversal)`),
    );
  });

  it("two fixed post-shadow mazes: every corridor, both directions, every bone eaten", () => {
    expect(otherMazes.length).toBe(2);
    for (const maze of otherMazes) {
      const ctx = makeCtx(maze);
      const corridors = withTreats(maze);
      fc.assert(
        fc.property(weightsArb, (weights) =>
          corridors.every((c) => [true, false].every((fwd) => fullWalkMisses(ctx, c, fwd, weights).length === 0)),
        ),
        propConfig(`${PROP} (fixed mazes, full walk)`),
      );
    }
  });

  it("walking at the real tick step (50 m/s at 60 Hz) also eats every Gaslamp bone", () => {
    if (!gaslampAvailable) return;
    const ctx = makeCtx(gaslampMaze!);
    const step = DEFAULT_CONFIG.woodySpeed / DEFAULT_CONFIG.tickRate;
    for (const c of withTreats(ctx.maze)) {
      for (const forward of [true, false]) {
        const ticks = Math.ceil(c.length / step);
        const budgets = split(c.length, Array.from({ length: ticks }, () => 1));
        const dir: 1 | -1 = forward ? 1 : -1;
        const end = walk(ctx, { woody: woodyAt(c, forward ? 0 : c.length, dir), eaten: ctx.maze.treats.map(() => false) }, budgets);
        const missed = treatsBetween(ctx.maze, c, 0, c.length).filter((i) => end.eaten[i] !== true);
        expect(missed, `${c.id} forward=${forward}`).toEqual([]);
      }
    }
  });
});
