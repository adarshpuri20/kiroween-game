// Feature: game-loop, Property 15: Flee rule picks the farthest option
// **Validates: Requirements 9.9, 9.12**
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { Maze } from "../../maze/types";
import { buildMazeIndex } from "../../planner/maze-index";
import { planFlee } from "../../planner/plan-flee";
import type { Position, Traversal } from "../../planner/types";
import { expandPosition, floydWarshall, toMm } from "../support/oracles";
import type { AllPairs } from "../support/oracles";
import { propConfig } from "../support/prop-config";
import { positionArb, syntheticMazeArb } from "../support/synthetic-maze";

type Opt = { corridorId: string; end: "start" | "end"; other: number; lengthMm: number; length: number };

/** Distance in mm from the threat to a Junction, from all-pairs distances. */
function dWOf(maze: Maze, fw: AllPairs, threat: Position, junctionId: number): number {
  const col = fw.slot.get(junctionId)!;
  let best = Infinity;
  for (const s of expandPosition(maze, threat)) {
    best = Math.min(best, s.costMm + fw.dist[fw.slot.get(s.junctionId)!]![col]!);
  }
  return best;
}

/** Incidences at a Junction read straight from the Corridor list (self-loops give two). */
function optionsAt(maze: Maze, junctionId: number): Opt[] {
  const out: Opt[] = [];
  for (const c of maze.corridors) {
    const base = { corridorId: c.id, lengthMm: toMm(c.length), length: c.length };
    if (c.from === junctionId) out.push({ ...base, end: "start", other: c.to });
    if (c.to === junctionId) out.push({ ...base, end: "end", other: c.from });
  }
  return out;
}

type Scenario = { maze: Maze; wolfy: Position; threat: Position; last: Traversal | null };

const scenarioArb: fc.Arbitrary<Scenario> = syntheticMazeArb.chain((maze) =>
  fc
    .tuple(positionArb(maze), positionArb(maze), fc.nat(), fc.boolean())
    .map(([wolfy, threat, pickAt, hasLast]) => {
      let last: Traversal | null = null;
      if (wolfy.kind === "junction" && hasLast) {
        const opts = optionsAt(maze, wolfy.junctionId);
        const o = opts[pickAt % opts.length];
        if (o) {
          // Wolfy arrived at this Junction through the end `o.end` of Corridor `o.corridorId`.
          last = {
            corridorId: o.corridorId,
            fromDistance: o.end === "start" ? o.length : 0,
            toDistance: o.end === "start" ? 0 : o.length,
            fromJunction: o.other,
            toJunction: wolfy.junctionId,
          };
        }
      }
      return { maze, wolfy, threat, last };
    }),
);

describe("Property 15: Flee rule picks the farthest option", () => {
  it("planFlee returns the one step to the option with the greatest distance from the threat", () => {
    fc.assert(
      fc.property(scenarioArb, ({ maze, wolfy, threat, last }) => {
        const fw = floydWarshall(maze);
        const index = buildMazeIndex(maze);
        const res = planFlee(index, wolfy, threat, last);
        expect(res.ok).toBe(true);
        if (!res.ok) return;
        const plan = res.value;
        expect(plan.steps).toHaveLength(1);
        const step = plan.steps[0]!;

        if (wolfy.kind === "junction") {
          const all = optionsAt(maze, wolfy.junctionId);
          const arrival =
            last === null
              ? null
              : { corridorId: last.corridorId, end: last.toDistance === 0 ? "start" : "end" };
          const fresh = all.filter((o) => !(arrival && o.corridorId === arrival.corridorId && o.end === arrival.end));
          const options = fresh.length > 0 ? fresh : all;
          const ranked = options
            .map((o) => ({ o, score: dWOf(maze, fw, threat, o.other) }))
            .sort(
              (a, b) =>
                b.score - a.score ||
                (a.o.corridorId < b.o.corridorId ? -1 : a.o.corridorId > b.o.corridorId ? 1 : 0) ||
                (a.o.end === b.o.end ? 0 : a.o.end === "start" ? -1 : 1),
            );
          const want = ranked[0]!.o;
          const maxScore = Math.max(...ranked.map((r) => r.score));
          expect(ranked[0]!.score).toBe(maxScore);
          expect(step.corridorId).toBe(want.corridorId);
          expect(step.fromJunction).toBe(wolfy.junctionId);
          expect(step.toJunction).toBe(want.other);
          expect(step.fromDistance).toBe(want.end === "start" ? 0 : want.length);
          expect(step.toDistance).toBe(want.end === "start" ? want.length : 0);
          expect(toMm(plan.length)).toBe(want.lengthMm);
        } else {
          const c = maze.corridors.find((x) => x.id === wolfy.corridorId)!;
          const lengthMm = toMm(c.length);
          const dMm = Math.min(lengthMm, Math.max(0, toMm(wolfy.distance)));
          const ends = [
            { junction: c.from, target: 0, mm: dMm },
            { junction: c.to, target: c.length, mm: lengthMm - dMm },
          ].map((e) => ({ ...e, score: dWOf(maze, fw, threat, e.junction) }));
          // Highest score, then smaller Junction_ID; a full tie keeps the `from` end.
          const want = ends.reduce((best, e) =>
            e.score > best.score || (e.score === best.score && e.junction < best.junction) ? e : best,
          );
          expect(step.corridorId).toBe(c.id);
          expect(step.fromJunction).toBeNull();
          expect(step.fromDistance).toBe(wolfy.distance);
          expect(step.toJunction).toBe(want.junction);
          expect(step.toDistance).toBe(want.target);
          expect(toMm(plan.length)).toBe(want.mm);
        }
      }),
      propConfig("Property 15: Flee rule picks the farthest option"),
    );
  });
});
