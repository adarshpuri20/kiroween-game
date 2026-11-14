// Feature: game-loop, Property 5: Treat sweep collects exactly the swept Treats
// **Validates: Requirements 6.2, 6.3, 6.4, 6.6, 18.4**
import fc from "fast-check";
import { describe, it } from "vitest";
import { DEFAULT_CONFIG } from "../../../game/config";
import type { SimContext, WoodyState } from "../../../game/sim/state";
import { advanceWoody, treatsInInterval } from "../../../game/sim/woody";
import { buildMazeIndex } from "../../../planner/maze-index";
import type { Maze } from "../../../maze/types";
import { propConfig } from "../../support/prop-config";
import { syntheticMazeArb } from "../../support/synthetic-maze";

const POINTS_PER_TREAT = 10;

function makeCtx(maze: Maze): SimContext {
  return { maze, index: buildMazeIndex(maze), config: DEFAULT_CONFIG };
}

/** Brute force: every Treat on the Corridor with lo <= distance <= hi. No binary search. */
function referenceInInterval(maze: Maze, corridorId: string, lo: number, hi: number): number[] {
  const out: number[] = [];
  maze.treats.forEach((t, i) => {
    if (t.corridorId === corridorId && t.distance >= lo && t.distance <= hi) out.push(i);
  });
  return out.sort((a, b) => a - b);
}

type Scenario = {
  maze: Maze;
  corridorId: string;
  length: number;
  start: number; // 0 < start < length
  dir: 1 | -1;
  budget: number; // stays on the Corridor
  budget2: number; // second leg after a reversal, stays on the Corridor
  eatenMask: boolean[];
};

const scenarioArb: fc.Arbitrary<Scenario> = syntheticMazeArb.chain((maze) =>
  fc
    .tuple(
      fc.constantFrom(...maze.corridors),
      fc.boolean(),
      fc.double({ min: 0, max: 1, noNaN: true }),
      fc.double({ min: 0, max: 1, noNaN: true }),
      fc.double({ min: 0, max: 1, noNaN: true }),
      fc.array(fc.boolean(), { minLength: maze.treats.length, maxLength: maze.treats.length }),
      fc.boolean(),
    )
    .map(([c, forward, fa, fb, fc2, eatenMask, snapToTreat]) => {
      const length = c.length;
      let start = Math.min(length - 0.001, Math.max(0.001, Math.round(fa * length * 1000) / 1000));
      if (snapToTreat) {
        const own = maze.treats.filter((t) => t.corridorId === c.id && t.distance > 0 && t.distance < length);
        if (own.length > 0) start = own[Math.floor(fa * own.length) % own.length]!.distance;
      }
      const dir: 1 | -1 = forward ? 1 : -1;
      const remaining = dir > 0 ? length - start : start;
      const budget = Math.max(1e-6, Math.min(remaining * 0.999, fb * remaining));
      const endPos = start + dir * budget;
      // After reversing at endPos, the leg runs the other way and stays on the Corridor.
      const remaining2 = dir > 0 ? endPos : length - endPos;
      const budget2 = Math.max(1e-6, Math.min(remaining2 * 0.999, fc2 * remaining2));
      return { maze, corridorId: c.id, length, start, dir, budget, budget2, eatenMask };
    }),
);

const woodyOn = (corridorId: string, distance: number, dir: 1 | -1): WoodyState => ({
  pos: { kind: "corridor", corridorId, distance },
  dir,
  heading: { x: dir, y: 0 },
  arrivedBy: null, trail: [],
});

describe("Property 5: Treat sweep collects exactly the swept Treats", () => {
  it("treatsInInterval equals the brute-force filter for any interval", () => {
    fc.assert(
      fc.property(
        syntheticMazeArb,
        fc.double({ min: -5, max: 100, noNaN: true }),
        fc.double({ min: 0, max: 100, noNaN: true }),
        fc.nat(),
        (maze, a, width, pick) => {
          const ctx = makeCtx(maze);
          const c = maze.corridors[pick % maze.corridors.length]!;
          const own = maze.treats.filter((t) => t.corridorId === c.id);
          // Alternate between an arbitrary interval and one whose ends sit exactly on Treats.
          const lo = pick % 2 === 0 || own.length === 0 ? a : own[pick % own.length]!.distance;
          const hi = pick % 2 === 0 || own.length === 0 ? a + width : lo + (pick % 3) * 12;
          const got = [...treatsInInterval(ctx, c.id, lo, hi)].sort((x, y) => x - y);
          const want = referenceInInterval(maze, c.id, lo, hi);
          return JSON.stringify(got) === JSON.stringify(want);
        },
      ),
      propConfig("treatsInInterval matches reference"),
    );
  });

  it("advanceWoody eats exactly the uneaten swept Treats, 10 points each, also after a reversal", () => {
    fc.assert(
      fc.property(scenarioArb, (s) => {
        const ctx = makeCtx(s.maze);
        const eaten0 = s.maze.treats.map((_, i) => s.eatenMask[i] === true);
        const frozen0 = eaten0.slice();
        const base = {
          input: null,
          treatsEaten: eaten0,
          powerUpsTaken: s.maze.powerUps.map(() => false),
        };

        // Leg 1.
        const r1 = advanceWoody({ ...base, woody: woodyOn(s.corridorId, s.start, s.dir) }, ctx, s.budget);
        const end1 = s.start + s.dir * s.budget;
        const swept1 = referenceInInterval(s.maze, s.corridorId, Math.min(s.start, end1), Math.max(s.start, end1));
        const new1 = swept1.filter((i) => !eaten0[i]);
        const want1 = eaten0.slice();
        for (const i of new1) want1[i] = true;

        if (JSON.stringify(r1.treatsEaten) !== JSON.stringify(want1)) return false;
        if (r1.treatsCollected !== new1.length) return false;
        if (r1.scoreGain !== new1.length * POINTS_PER_TREAT) return false;
        if (JSON.stringify(eaten0) !== JSON.stringify(frozen0)) return false; // input not mutated
        if (r1.woody.pos.kind !== "corridor") return false;

        // Reversal at the turn point, then leg 2 back along the same Corridor.
        const dir2: 1 | -1 = s.dir > 0 ? -1 : 1;
        const r2 = advanceWoody(
          { ...base, treatsEaten: r1.treatsEaten, woody: woodyOn(s.corridorId, end1, dir2) },
          ctx,
          s.budget2,
        );
        const end2 = end1 + dir2 * s.budget2;
        const swept2 = referenceInInterval(s.maze, s.corridorId, Math.min(end1, end2), Math.max(end1, end2));
        const new2 = swept2.filter((i) => !want1[i]); // treats already eaten are never awarded again
        const want2 = want1.slice();
        for (const i of new2) want2[i] = true;

        if (JSON.stringify(r2.treatsEaten) !== JSON.stringify(want2)) return false;
        if (r2.treatsCollected !== new2.length) return false;
        if (r2.scoreGain !== new2.length * POINTS_PER_TREAT) return false;

        // Sweeping the same interval again awards nothing.
        const r3 = advanceWoody(
          { ...base, treatsEaten: r2.treatsEaten, woody: woodyOn(s.corridorId, end1, dir2) },
          ctx,
          s.budget2,
        );
        return r3.treatsCollected === 0 && r3.scoreGain === 0 && r3.treatsEaten === r2.treatsEaten;
      }),
      propConfig("advanceWoody treat sweep matches reference"),
    );
  });
});
