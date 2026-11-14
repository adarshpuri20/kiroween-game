import fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { Corridor } from "../../maze/types";
import { buildMazeIndex, type Incidence } from "../../planner/maze-index";
import { shuffleMazeArrays, syntheticMazeArb } from "../support/synthetic-maze";
import { propConfig } from "../support/prop-config";

type Pt = readonly [number, number];

/** Independent reference: unit vector of the first non-zero segment, or of the reversed last one. */
function expectedHeading(polyline: readonly Pt[], end: "start" | "end"): { x: number; y: number } {
  const n = polyline.length;
  for (let k = 0; k + 1 < n; k++) {
    const [p, q] =
      end === "start"
        ? [polyline[k]!, polyline[k + 1]!]
        : [polyline[n - 1 - k]!, polyline[n - 2 - k]!];
    const dx = q[0] - p[0];
    const dy = q[1] - p[1];
    const len = Math.hypot(dx, dy);
    if (len > 0) return { x: dx / len, y: dy / len };
  }
  return { x: 0, y: 0 };
}

function key(i: Incidence): string {
  return `${i.corridorId}|${i.end}`;
}

function endsOf(c: Corridor): { junctionId: number; end: "start" | "end" }[] {
  return [
    { junctionId: c.from, end: "start" },
    { junctionId: c.to, end: "end" },
  ];
}

// Feature: game-loop, Property 21: Junction lookup and headings
// **Validates: Requirements 4.6, 5.3, 5.16, 9.12**
describe("Property 21: Junction lookup and headings", () => {
  it("lists every Corridor at each end, sums to twice the Corridor count, and is sorted", () => {
    fc.assert(
      fc.property(syntheticMazeArb, (maze) => {
        const index = buildMazeIndex(maze);

        let total = 0;
        for (const list of index.incident.values()) {
          total += list.length;
          for (let i = 1; i < list.length; i++) {
            const a = list[i - 1]!;
            const b = list[i]!;
            const cmp =
              a.corridorId < b.corridorId
                ? -1
                : a.corridorId > b.corridorId
                  ? 1
                  : a.end === b.end
                    ? 0
                    : a.end === "start"
                      ? -1
                      : 1;
            expect(cmp).toBeLessThan(0);
          }
        }
        expect(total).toBe(2 * maze.corridors.length);

        for (const c of maze.corridors) {
          for (const e of endsOf(c)) {
            const list = index.incident.get(e.junctionId) ?? [];
            const matches = list.filter((x) => x.corridorId === c.id && x.end === e.end);
            expect(matches).toHaveLength(1);
          }
          if (c.from === c.to) {
            const list = index.incident.get(c.from) ?? [];
            expect(list.filter((x) => x.corridorId === c.id)).toHaveLength(2);
          }
        }
      }),
      propConfig("junction lookup lists"),
    );
  });

  it("gives every Corridor_End_Heading as the unit vector of the matching polyline segment", () => {
    fc.assert(
      fc.property(syntheticMazeArb, (maze) => {
        const index = buildMazeIndex(maze);
        const byId = new Map(maze.corridors.map((c) => [c.id, c]));
        for (const list of index.incident.values()) {
          for (const inc of list) {
            const c = byId.get(inc.corridorId)!;
            const want = expectedHeading(c.polyline, inc.end);
            expect(Math.hypot(inc.heading.x, inc.heading.y)).toBeCloseTo(1, 9);
            expect(inc.heading.x).toBeCloseTo(want.x, 9);
            expect(inc.heading.y).toBeCloseTo(want.y, 9);
            expect(inc.other).toBe(inc.end === "start" ? c.to : c.from);
          }
        }
      }),
      propConfig("corridor end headings"),
    );
  });

  it("does not depend on the order of the Maze arrays", () => {
    fc.assert(
      fc.property(syntheticMazeArb, fc.integer({ min: 0, max: 0xffffffff }), (maze, seed) => {
        const a = buildMazeIndex(maze);
        const b = buildMazeIndex(shuffleMazeArrays(maze, seed));
        expect(b.incident.size).toBe(a.incident.size);
        for (const [id, list] of a.incident) {
          expect((b.incident.get(id) ?? []).map(key)).toEqual(list.map(key));
          expect(b.incident.get(id)).toEqual(list);
        }
      }),
      propConfig("junction lookup order independence"),
    );
  });
});
