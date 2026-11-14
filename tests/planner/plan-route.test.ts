import { describe, expect, it } from "vitest";
import type { Maze } from "../../maze/types";
import { buildMazeIndex } from "../../planner/maze-index";
import { pathLength } from "../../planner/path-length";
import { planRoute } from "../../planner/plan-route";
import type { Position } from "../../planner/types";

// Square: 1(0,0) 2(10,0) 3(0,10) 4(10,10). Routes 1->4: b,d (via 2) or a,c (via 3).
function square(): Maze {
  const corridor = (id: string, from: number, to: number, a: [number, number], b: [number, number]) => ({
    id,
    from,
    to,
    length: 10,
    polyline: [a, b] as [number, number][],
  });
  return {
    generatorVersion: "t",
    attribution: "t",
    neighbourhoodId: "t",
    seed: 0,
    bbox: { south: 0, west: 0, north: 1, east: 1 },
    origin: { lat: 0, lon: 0 },
    junctions: [
      { id: 1, x: 0, y: 0 },
      { id: 2, x: 10, y: 0 },
      { id: 3, x: 0, y: 10 },
      { id: 4, x: 10, y: 10 },
    ],
    corridors: [
      corridor("d", 2, 4, [10, 0], [10, 10]),
      corridor("b", 1, 2, [0, 0], [10, 0]),
      corridor("c", 3, 4, [0, 10], [10, 10]),
      corridor("a", 1, 3, [0, 0], [0, 10]),
    ],
    treats: [],
    powerUps: [],
    puppyStart: 1,
    den: 4,
  };
}

const J = (junctionId: number): Position => ({ kind: "junction", junctionId });
const C = (corridorId: string, distance: number): Position => ({ kind: "corridor", corridorId, distance });

describe("planRoute", () => {
  const index = buildMazeIndex(square());

  it("gives an empty Plan for equal Positions", () => {
    for (const p of [J(1), C("a", 4)]) {
      const r = planRoute(index, p, p);
      expect(r).toEqual({ ok: true, value: { steps: [], length: 0 } });
    }
  });

  it("returns PlannerError for unknown ids without throwing", () => {
    const r1 = planRoute(index, J(99), J(1));
    expect(r1.ok).toBe(false);
    if (!r1.ok) expect(r1.error.kind).toBe("unknown-junction");
    const r2 = planRoute(index, J(1), C("zz", 1));
    expect(r2.ok).toBe(false);
    if (!r2.ok) expect(r2.error.kind).toBe("unknown-corridor");
  });

  it("takes the direct route on the same Corridor", () => {
    const r = planRoute(index, C("a", 2), C("a", 7.5));
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.length).toBe(5.5);
      expect(r.value.steps).toEqual([
        { corridorId: "a", fromDistance: 2, toDistance: 7.5, fromJunction: null, toJunction: null },
      ]);
    }
  });

  it("breaks a tie by the smaller Corridor_ID sequence", () => {
    const r = planRoute(index, J(1), J(4));
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.steps.map((s) => s.corridorId)).toEqual(["a", "c"]);
      expect(r.value.length).toBe(20);
    }
  });

  it("uses partial first and last steps", () => {
    const r = planRoute(index, C("a", 4), C("d", 3));
    expect(r.ok).toBe(true);
    if (r.ok) {
      // 4 to junction 1 (4), b (10), then 3 up d from junction 2: 17; via 3 and 4: 6+10+7=23
      expect(r.value.length).toBe(17);
      expect(r.value.steps.map((s) => s.corridorId)).toEqual(["a", "b", "d"]);
      expect(r.value.steps[0]?.fromJunction).toBeNull();
      expect(r.value.steps[2]?.toJunction).toBeNull();
      expect(r.value.steps[2]?.toDistance).toBe(3);
    }
  });

  it("pathLength equals the Plan length", () => {
    const pairs: [Position, Position][] = [
      [J(1), J(4)],
      [C("a", 4), C("d", 3)],
      [C("b", 1), C("b", 9)],
    ];
    for (const [a, b] of pairs) {
      const plan = planRoute(index, a, b);
      const len = pathLength(index, a, b);
      expect(plan.ok && len.ok && plan.value.length === len.value).toBe(true);
    }
  });

  it("leaves the Maze unchanged", () => {
    const maze = square();
    const before = JSON.stringify(maze);
    const idx = buildMazeIndex(maze);
    planRoute(idx, J(1), J(4));
    planRoute(idx, C("a", 4), C("d", 3));
    expect(JSON.stringify(maze)).toBe(before);
  });
});
