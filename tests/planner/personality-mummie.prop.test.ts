import fc from "fast-check";
import { describe, it } from "vitest";
import type { Maze } from "../../maze/types";
import { buildMazeIndex } from "../../planner/maze-index";
import type { MonsterView, WorldSnapshot } from "../../planner/monster-types";
import { MONSTER_ORDER } from "../../planner/monster-types";
import { pathLength } from "../../planner/path-length";
import { planMummieTarget } from "../../planner/personality-mummie";
import type { Position } from "../../planner/types";

const lengths: Record<string, number> = { A: 100, B: 100, C: 100, D: 100, E: 100, F: 141.421 };
const maze: Maze = {
  generatorVersion: "t",
  attribution: "",
  neighbourhoodId: "t",
  seed: 0,
  bbox: { south: 0, west: 0, north: 1, east: 1 },
  origin: { lat: 0, lon: 0 },
  junctions: [
    { id: 1, x: 0, y: 0 },
    { id: 2, x: 100, y: 0 },
    { id: 3, x: 200, y: 0 },
    { id: 4, x: 100, y: 100 },
    { id: 5, x: 100, y: -100 },
    { id: 6, x: 300, y: 0 },
  ],
  corridors: [
    { id: "A", from: 1, to: 2, length: 100, polyline: [[0, 0], [100, 0]] },
    { id: "B", from: 2, to: 3, length: 100, polyline: [[100, 0], [200, 0]] },
    { id: "C", from: 2, to: 4, length: 100, polyline: [[100, 0], [100, 100]] },
    { id: "D", from: 2, to: 5, length: 100, polyline: [[100, 0], [100, -100]] },
    { id: "E", from: 3, to: 6, length: 100, polyline: [[200, 0], [300, 0]] },
    { id: "F", from: 4, to: 3, length: 141.421, polyline: [[100, 100], [200, 0]] },
  ],
  treats: [],
  powerUps: [],
  puppyStart: 1,
  den: 2,
};
const index = buildMazeIndex(maze);

const position: fc.Arbitrary<Position> = fc.oneof(
  fc.constantFrom(1, 2, 3, 4, 5, 6).map((junctionId): Position => ({ kind: "junction", junctionId })),
  fc
    .tuple(fc.constantFrom("A", "B", "C", "D", "E", "F"), fc.double({ min: 0.01, max: 0.99, noNaN: true }))
    .map(([corridorId, f]): Position => ({
      kind: "corridor",
      corridorId,
      distance: Math.round((lengths[corridorId] ?? 0) * f * 1000) / 1000,
    })),
);

/** Brute-force model: independent of the implementation's Dijkstra reuse. */
function model(w: WorldSnapshot, self: MonsterView): number {
  const wp = w.woody.pos;
  let next: number;
  let from: number | null = null;
  if (wp.kind === "junction") {
    next = wp.junctionId;
  } else {
    const c = maze.corridors.find((x) => x.id === wp.corridorId);
    if (!c) throw new Error("bad corridor");
    next = w.woody.dir === 1 ? c.to : c.from;
    from = w.woody.dir === 1 ? c.from : c.to;
  }
  const cands = new Set<number>();
  for (const c of maze.corridors) {
    if (c.from === next && c.to !== next) cands.add(c.to);
    if (c.to === next && c.from !== next) cands.add(c.from);
  }
  if (from !== null) cands.delete(from);
  if (cands.size === 0) return next;
  const others = w.monsters.filter((m) => m.name !== self.name && m.released);
  let best = -1;
  let bestScore = -Infinity;
  for (const c of [...cands].sort((a, b) => a - b)) {
    let score = Infinity;
    for (const m of others) {
      const l = pathLength(index, m.pos, { kind: "junction", junctionId: c });
      if (!l.ok) throw new Error("path error");
      score = Math.min(score, Math.round(l.value * 1000));
    }
    if (score > bestScore) {
      bestScore = score;
      best = c;
    }
  }
  return best;
}

describe("Property 7: Mummie targets the adjacent Junction farthest from the other monsters", () => {
  /** **Validates: Requirements 4.1, 4.2, 4.3** */
  it("matches a brute-force model", () => {
    fc.assert(
      fc.property(
        position,
        fc.constantFrom<1 | -1>(1, -1),
        fc.array(fc.record({ pos: position, released: fc.boolean() }), { minLength: 4, maxLength: 4 }),
        (woodyPos, dir, ms) => {
          const monsters: MonsterView[] = MONSTER_ORDER.map((name, i) => ({
            name,
            pos: ms[i]?.pos ?? woodyPos,
            mode: "normal",
            charging: false,
            last: null,
            released: ms[i]?.released ?? true,
          }));
          const w: WorldSnapshot = {
            neighbourhoodId: "t",
            seed: 1,
            beatIndex: 0,
            woody: { pos: woodyPos, dir, heading: { x: 1, y: 0 } },
            trail: [],
            monsters,
            params: { chargeRange: 120, chargeStopRange: 180, lookAhead: 60, trailReach: 8, wanderEpochBeats: 6 },
          };
          const self = monsters[2] as MonsterView;
          const r = planMummieTarget(index, self, w);
          if (!r.ok) return false;
          const t = r.value.target;
          return t.kind === "junction" && t.junctionId === model(w, self) && r.value.intentKind === "blocking";
        },
      ),
      { numRuns: 200 },
    );
  });
});
