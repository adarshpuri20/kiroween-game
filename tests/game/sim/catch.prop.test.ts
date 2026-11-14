// Feature: game-loop, Property 11: No tunnelling
// **Validates: Requirements 11.3, 11.4, 18.6**
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { assertNoTunnelling, DEFAULT_CONFIG, frightenedSpeed, stepMetres, wolfySpeed } from "../../../game/config";
import { isCatch } from "../../../game/sim/catch";
import { buildMazeIndex } from "../../../planner/maze-index";
import type { Position } from "../../../planner/types";
import type { Maze } from "../../../maze/types";
import { gaslampAvailable, gaslampMaze, gaslampName } from "../../support/gaslamp";
import { propConfig } from "../../support/prop-config";
import { syntheticMazeArb } from "../../support/synthetic-maze";

const config = DEFAULT_CONFIG;
const radius = config.catchRadius;
// isCatch compares whole millimetres and Corridor length may differ from the polyline by 1 mm.
const TOLERANCE = 0.002;

const onCorridor = (corridorId: string, distance: number): Position => ({ kind: "corridor", corridorId, distance });

describe("Property 11: No tunnelling", () => {
  it("default config satisfies assertNoTunnelling", () => {
    expect(assertNoTunnelling(config)).toBe(true);
  });

  const approachArb = fc.record({
    corridorPick: fc.nat(),
    fa: fc.integer({ min: 1, max: 999 }),
    fb: fc.integer({ min: 1, max: 999 }),
    woodyFrac: fc.integer({ min: 1, max: 100 }),
    wolfyFrac: fc.integer({ min: 1, max: 100 }),
  });
  type Approach = { corridorPick: number; fa: number; fb: number; woodyFrac: number; wolfyFrac: number };

  function checkApproach(maze: Maze, { corridorPick, fa, fb, woodyFrac, wolfyFrac }: Approach): void {
    const maxWoody = config.woodySpeed;
    const maxWolfy = Math.max(wolfySpeed(config), frightenedSpeed(config));
        const straight = maze.corridors.filter((c) => c.from !== c.to);
        const corridor = straight[corridorPick % straight.length]!;
        const lo = Math.min(fa, fb) / 1000;
        const hi = Math.max(fa, fb) / 1000;
        let a = corridor.length * lo; // Woody, moving up
        let b = corridor.length * hi; // Wolfy, moving down
        fc.pre(b - a > radius + 0.01);

        // Speeds not above the configured ones, so closing step <= (woodySpeed + max Wolfy speed) / tickRate.
        const stepA = stepMetres(config, (maxWoody * woodyFrac) / 100);
        const stepB = stepMetres(config, (maxWolfy * wolfyFrac) / 100);
        expect(stepA + stepB).toBeLessThanOrEqual(2 * radius);

        const index = buildMazeIndex(maze);
        let caught = false;
        for (let tick = 0; tick < 100000; tick++) {
          const gap = b - a;
          const caughtNow = isCatch(index, onCorridor(corridor.id, a), onCorridor(corridor.id, b), radius);
          // A catch must be reported in the first Tick in which the gap is within the radius.
          if (Math.abs(gap) <= radius - TOLERANCE) {
            expect(caughtNow).toBe(true);
          }
          if (caughtNow) {
            caught = true;
            break;
          }
          // Not caught: they must not have swapped sides.
          expect(gap).toBeGreaterThan(0);
          a += stepA;
          b -= stepB;
        }
        expect(caught).toBe(true);
  }

  it("two movers approaching on one Corridor are caught before they pass each other", () => {
    fc.assert(
      fc.property(syntheticMazeArb, approachArb, (maze, approach) => {
        checkApproach(maze, approach);
      }),
      propConfig("Property 11: No tunnelling"),
    );
  });

  it.skipIf(!gaslampAvailable)(gaslampName("movers approaching on a Gaslamp Corridor are caught before they pass"), () => {
    fc.assert(
      fc.property(approachArb, (approach) => {
        checkApproach(gaslampMaze!, approach);
      }),
      propConfig("Property 11: No tunnelling (Gaslamp)"),
    );
  }, 60000);
});
