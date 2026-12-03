import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG } from "../../../game/config";
import { applyEvents } from "../../../game/sim/apply-events";
import type { Dir } from "../../../game/sim/events";
import { type GameState, type SimContext, createRound } from "../../../game/sim/state";
import { headingAt } from "../../../planner/geometry";
import { buildMazeIndex } from "../../../planner/maze-index";
import type { Maze } from "../../../maze/types";
import { advanceWoody } from "../../../game/sim/woody";
import type { WoodyState } from "../../../game/sim/state";
import { propConfig } from "../../support/prop-config";
import { syntheticMazeArb } from "../../support/synthetic-maze";

// Feature: steering-and-home, mid-street rule in Woody's view: only Down reverses.
// **Validates: Requirements 2.1, 2.2**

const DIRS: readonly Dir[] = ["up", "down", "left", "right"];
const WOODY = { ...DEFAULT_CONFIG, steering: "woody" as const };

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

describe("Woody's view: only Down reverses mid-street", () => {
  it("Down reverses in place; Up, Left and Right buffer and leave Woody going", () => {
    fc.assert(
      fc.property(scenarioArb, ({ maze, ci, frac, dir, press }) => {
        const ctx: SimContext = { maze, index: buildMazeIndex(maze), config: WOODY };
        const corridor = maze.corridors[ci]!;
        const distance = corridor.length * frac;
        const indexed = ctx.index.corridors.get(corridor.id)!;
        const heading = headingAt(indexed.corridor, distance, dir);
        const before: GameState = {
          ...createRound(ctx, 0),
          screen: "playing",
          input: null,
          woody: { pos: { kind: "corridor", corridorId: corridor.id, distance }, dir, heading, arrivedBy: null, trail: [] },
        };
        const after = applyEvents(before, ctx, [{ type: "dir", dir: press }]);
        expect(after.woody.pos).toEqual(before.woody.pos);
        if (press === "down") {
          expect(after.woody.dir).toBe(dir === 1 ? -1 : 1);
          expect(after.woody.heading).toEqual(headingAt(indexed.corridor, distance, after.woody.dir));
          expect(after.input).toBeNull();
        } else {
          expect(after.woody.dir).toBe(dir);
          expect(after.woody.heading).toEqual(heading);
          expect(after.input).toBe(press);
        }
      }),
      propConfig("steering-and-home: only Down reverses"),
    );
  });
});

// Feature: steering-and-home, junction rule in Woody's view: rotating the maze leaves the chosen Corridor unchanged.
// **Validates: Requirements 2.3, 2.7**
const rotate = (maze: Maze, quarterTurns: number): Maze => {
  const turn = (x: number, y: number): [number, number] => {
    let p: [number, number] = [x, y];
    for (let i = 0; i < quarterTurns; i++) p = [-p[1], p[0]];
    return p;
  };
  return {
    ...maze,
    junctions: maze.junctions.map((j) => {
      const [x, y] = turn(j.x, j.y);
      return { ...j, x, y };
    }),
    corridors: maze.corridors.map((c) => ({ ...c, polyline: c.polyline.map(([x, y]) => turn(x, y)) })),
  };
};

const junctionScenarioArb = syntheticMazeArb.chain((maze) =>
  fc
    .tuple(
      fc.integer({ min: 0, max: 1_000_000 }),
      fc.integer({ min: 0, max: 1_000_000 }),
      fc.constantFrom<Dir | null>(...DIRS, null),
      fc.constantFrom(1, 2, 3),
    )
    .map(([ji, ai, press, turns]) => ({ maze, ji, ai, press, turns })),
);

describe("Woody's view: rotating the maze does not change the choice at a junction", () => {
  it("same Corridor and direction taken after a 90, 180 or 270 degree rotation", () => {
    fc.assert(
      fc.property(junctionScenarioArb, ({ maze, ji, ai, press, turns }) => {
        const leave = (m: Maze): { corridorId: string; dir: 1 | -1; input: Dir | null } | null => {
          const ctx: SimContext = { maze: m, index: buildMazeIndex(m), config: WOODY };
          const junction = m.junctions[ji % m.junctions.length]!;
          const incs = ctx.index.incident.get(junction.id) ?? [];
          const arrival = incs[ai % incs.length];
          if (arrival === undefined) return null;
          const woody: WoodyState = {
            pos: { kind: "junction", junctionId: junction.id },
            dir: arrival.end === "end" ? 1 : -1,
            heading: { x: -arrival.heading.x, y: -arrival.heading.y },
            arrivedBy: { corridorId: arrival.corridorId, end: arrival.end },
            trail: [],
          };
          const start = createRound(ctx, 0);
          const r = advanceWoody(
            { woody, input: press, treatsEaten: start.treatsEaten, powerUpsTaken: start.powerUpsTaken },
            ctx,
            0.01,
          );
          return r.woody.pos.kind === "corridor"
            ? { corridorId: r.woody.pos.corridorId, dir: r.woody.dir, input: r.input }
            : null;
        };
        expect(leave(rotate(maze, turns))).toEqual(leave(maze));
      }),
      propConfig("steering-and-home: rotation invariance"),
    );
  });
});
