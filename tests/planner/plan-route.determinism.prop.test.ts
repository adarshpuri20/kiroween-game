import fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { Maze } from "../../maze/types";
import { buildMazeIndex } from "../../planner/maze-index";
import { planRoute } from "../../planner/plan-route";
import type { Position } from "../../planner/types";
import { floydWarshall, toMm } from "../support/oracles";
import { propConfig } from "../support/prop-config";
import { positionPairArb, shuffleMazeArrays, syntheticMazeArb } from "../support/synthetic-maze";

type Case = { maze: Maze; pair: [Position, Position]; seed: number };

const caseArb: fc.Arbitrary<Case> = syntheticMazeArb.chain((maze) =>
  fc
    .tuple(positionPairArb(maze), fc.integer({ min: 0, max: 0x7fffffff }))
    .map(([pair, seed]) => ({ maze, pair, seed })),
);

/** Smallest Corridor_ID sequence among all shortest Junction-to-Junction routes. */
function referenceSequence(maze: Maze, from: number, to: number): string[] {
  const fw = floydWarshall(maze);
  const t = fw.slot.get(to)!;
  const seq: string[] = [];
  let u = from;
  while (u !== to) {
    let best: { id: string; next: number } | undefined;
    for (const c of maze.corridors) {
      for (const [a, b] of [
        [c.from, c.to],
        [c.to, c.from],
      ] as const) {
        if (a !== u) continue;
        const need = fw.dist[fw.slot.get(u)!]![t]!;
        if (toMm(c.length) + fw.dist[fw.slot.get(b)!]![t]! !== need) continue;
        if (!best || c.id < best.id) best = { id: c.id, next: b };
      }
    }
    if (!best) throw new Error("no shortest step in a connected Maze");
    seq.push(best.id);
    u = best.next;
  }
  return seq;
}

// Feature: game-loop, Property 18: Planner is deterministic and independent of array order
// **Validates: Requirements 10.2, 10.3, 10.8, 10.14, 18.10**
describe("Property 18: Planner is deterministic and independent of array order", () => {
  it("gives equal Plans on repeated calls and does not modify the Maze", () => {
    fc.assert(
      fc.property(caseArb, ({ maze, pair: [a, b] }) => {
        const before = structuredClone(maze);
        const index = buildMazeIndex(maze);
        const first = planRoute(index, a, b);
        const second = planRoute(index, a, b);
        const fresh = planRoute(buildMazeIndex(maze), a, b);
        expect(second).toEqual(first);
        expect(fresh).toEqual(first);
        expect(maze).toEqual(before);
      }),
      propConfig("plan-route determinism"),
    );
  });

  it("gives an equal Plan for any permutation of the Maze arrays", () => {
    fc.assert(
      fc.property(caseArb, ({ maze, pair: [a, b], seed }) => {
        const shuffled = shuffleMazeArrays(maze, seed);
        const plain = planRoute(buildMazeIndex(maze), a, b);
        const permuted = planRoute(buildMazeIndex(shuffled), a, b);
        expect(permuted).toEqual(plain);
      }),
      propConfig("plan-route order independence"),
    );
  });

  it("picks the smallest Corridor_ID sequence among equal-length Junction routes", () => {
    fc.assert(
      fc.property(
        syntheticMazeArb.chain((maze) =>
          fc
            .tuple(fc.constantFrom(...maze.junctions), fc.constantFrom(...maze.junctions))
            .map(([a, b]) => ({ maze, a: a.id, b: b.id })),
        ),
        ({ maze, a, b }) => {
          const result = planRoute(
            buildMazeIndex(maze),
            { kind: "junction", junctionId: a },
            { kind: "junction", junctionId: b },
          );
          expect(result.ok).toBe(true);
          if (!result.ok) return;
          expect(result.value.steps.map((s) => s.corridorId)).toEqual(
            referenceSequence(maze, a, b),
          );
        },
      ),
      propConfig("plan-route tie-break"),
    );
  });
});
