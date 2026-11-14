// Feature: game-loop, Property 20: Unknown references give an error value
// **Validates: Requirements 10.12**
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { buildMazeIndex } from "../../planner/maze-index";
import { planRoute } from "../../planner/plan-route";
import type { Position } from "../../planner/types";
import { positionArb, syntheticMazeArb } from "../support/synthetic-maze";
import { propConfig } from "../support/prop-config";

type Bad = { position: Position; expectKind: string };

function badArb(maze: Parameters<typeof positionArb>[0]): fc.Arbitrary<Bad> {
  const junctionIds = new Set(maze.junctions.map((j) => j.id));
  const corridorIds = new Set(maze.corridors.map((c) => c.id));
  const unknownJunction = fc
    .integer({ min: -1000, max: 100000 })
    .filter((n) => !junctionIds.has(n))
    .map((junctionId): Bad => ({
      position: { kind: "junction", junctionId },
      expectKind: "unknown-junction",
    }));
  const unknownCorridor = fc
    .string({ maxLength: 12 })
    .filter((s) => !corridorIds.has(s))
    .map((corridorId): Bad => ({
      position: { kind: "corridor", corridorId, distance: 1 },
      expectKind: "unknown-corridor",
    }));
  const badDistance = fc
    .tuple(
      fc.constantFrom(...maze.corridors),
      fc.oneof(
        fc.double({ min: 0.001, max: 1000, noNaN: true }).map((x) => ({ over: x })),
        fc.double({ min: 0.001, max: 1000, noNaN: true }).map((x) => ({ under: x })),
        fc.constantFrom({ special: Number.NaN }, { special: Infinity }, { special: -Infinity }),
      ),
    )
    .map(([c, k]): Bad => {
      let distance: number;
      if ("over" in k) distance = c.length + k.over;
      else if ("under" in k) distance = -k.under;
      else distance = k.special;
      return {
        position: { kind: "corridor", corridorId: c.id, distance },
        expectKind: "distance-out-of-range",
      };
    });
  return fc.oneof(unknownJunction, unknownCorridor, badDistance);
}

describe("planRoute unknown references (Property 20)", () => {
  it("returns an error value that names the reference and never throws", () => {
    const arb = syntheticMazeArb.chain((maze) =>
      fc.record({
        maze: fc.constant(maze),
        bad: badArb(maze),
        good: positionArb(maze),
        badIsStart: fc.boolean(),
      }),
    );
    fc.assert(
      fc.property(arb, ({ maze, bad, good, badIsStart }) => {
        const index = buildMazeIndex(maze);
        const start = badIsStart ? bad.position : good;
        const target = badIsStart ? good : bad.position;
        const result = planRoute(index, start, target);
        expect(result.ok).toBe(false);
        if (result.ok) return;
        expect(result.error.kind).toBe(bad.expectKind);
        if (bad.position.kind === "junction" && result.error.kind === "unknown-junction") {
          expect(result.error.junctionId).toBe(bad.position.junctionId);
        }
        if (bad.position.kind === "corridor" && "corridorId" in result.error) {
          expect(result.error.corridorId).toBe(bad.position.corridorId);
        }
        if (result.error.kind === "distance-out-of-range" && bad.position.kind === "corridor") {
          expect(Object.is(result.error.distance, bad.position.distance)).toBe(true);
        }
      }),
      propConfig("Property 20: Unknown references give an error value"),
    );
  });

  it("returns an error value when both references are unknown", () => {
    fc.assert(
      fc.property(
        syntheticMazeArb.chain((maze) =>
          fc.record({ maze: fc.constant(maze), a: badArb(maze), b: badArb(maze) }),
        ),
        ({ maze, a, b }) => {
          const result = planRoute(buildMazeIndex(maze), a.position, b.position);
          expect(result.ok).toBe(false);
        },
      ),
      propConfig("Property 20: both references unknown"),
    );
  });
});
