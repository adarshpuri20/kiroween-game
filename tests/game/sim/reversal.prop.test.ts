import * as fc from "fast-check";
import { describe, it } from "vitest";
import { expect } from "vitest";
import { DEFAULT_CONFIG } from "../../../game/config";
import { applyEvents } from "../../../game/sim/apply-events";
import { type Dir, dirVector } from "../../../game/sim/events";
import { type GameState, type SimContext, createRound } from "../../../game/sim/state";
import { dot, headingAt } from "../../../planner/geometry";
import { buildMazeIndex } from "../../../planner/maze-index";
import { propConfig } from "../../support/prop-config";
import { syntheticMazeArb } from "../../support/synthetic-maze";

// Feature: game-loop, Property 4: Opposite press reverses at once
// **Validates: Requirements 5.7, 5.8, 5.9, 18.3**

const DIRS: readonly Dir[] = ["up", "down", "left", "right"];
const LIMIT = Math.cos((DEFAULT_CONFIG.turnToleranceDeg * Math.PI) / 180);
// This property pins the angle rule used without the screen compass; the compass rule is pinned in compass.test.ts.
const NO_COMPASS = { ...DEFAULT_CONFIG, compassNorthScale: null };
const BOUNDARY_MARGIN = 1e-6;

const scenarioArb = syntheticMazeArb.chain((maze) =>
  fc
    .tuple(
      fc.integer({ min: 0, max: maze.corridors.length - 1 }),
      fc.double({ min: 0.001, max: 0.999, noNaN: true }),
      fc.constantFrom<1 | -1>(1, -1),
      fc.constantFrom(...DIRS),
    )
    .map(([ci, frac, dir, press]) => ({ maze, ci, frac, dir, press })),
);

describe("Property 4: Opposite press reverses at once", () => {
  it("reverses on the same Corridor and distance when the press is within 60 degrees of the reverse Heading", () => {
    fc.assert(
      fc.property(scenarioArb, ({ maze, ci, frac, dir, press }) => {
        const ctx: SimContext = { maze, index: buildMazeIndex(maze), config: NO_COMPASS };
        const corridor = maze.corridors[ci]!;
        const distance = corridor.length * frac;
        const indexed = ctx.index.corridors.get(corridor.id)!;
        const heading = headingAt(indexed.corridor, distance, dir);
        const c = dot(dirVector(press), heading);
        // Skip presses that sit on the 60 degree boundary, where float noise decides.
        fc.pre(Math.abs(c + LIMIT) > BOUNDARY_MARGIN);

        const base = createRound(ctx, 0);
        const before: GameState = {
          ...base,
          screen: "playing",
          input: null,
          woody: {
            pos: { kind: "corridor", corridorId: corridor.id, distance },
            dir,
            heading,
            arrivedBy: null, trail: [],
          },
        };
        const snapshot = JSON.stringify(before);
        const after = applyEvents(before, ctx, [{ type: "dir", dir: press }]);
        expect(JSON.stringify(before)).toBe(snapshot); // input not mutated

        if (c <= -LIMIT) {
          // Reversal: same Corridor, same distance, opposite direction, nothing buffered.
          expect(after.woody.pos).toEqual(before.woody.pos);
          expect(after.woody.dir).toBe(dir === 1 ? -1 : 1);
          expect(after.woody.heading).toEqual(headingAt(indexed.corridor, distance, after.woody.dir));
          expect(after.input).toBeNull();
        } else {
          // No reversal: direction unchanged, the press waits in the buffer.
          expect(after.woody.pos).toEqual(before.woody.pos);
          expect(after.woody.dir).toBe(dir);
          expect(after.woody.heading).toEqual(heading);
          expect(after.input).toBe(press);
        }
      }),
      propConfig("Property 4: Opposite press reverses at once"),
    );
  });
});
