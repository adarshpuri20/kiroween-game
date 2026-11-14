import { describe, expect, it } from "vitest";
import type { Maze } from "../../maze/types";
import * as api from "../../planner/index";
import { buildMazeIndex, planFlee } from "../../planner/index";
import type { Position, Traversal } from "../../planner/index";

// Star: centre 2 at (10,0) with spokes a(1-2), b(2-3), c(2-4), all 10 m. Junctions 1, 3, 4 are Dead_Ends.
function star(): Maze {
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
      { id: 3, x: 20, y: 0 },
      { id: 4, x: 10, y: 10 },
    ],
    corridors: [
      corridor("c", 2, 4, [10, 0], [10, 10]),
      corridor("b", 2, 3, [10, 0], [20, 0]),
      corridor("a", 1, 2, [0, 0], [10, 0]),
    ],
    treats: [],
    powerUps: [],
    puppyStart: 1,
    den: 4,
  };
}

const J = (junctionId: number): Position => ({ kind: "junction", junctionId });
const C = (corridorId: string, distance: number): Position => ({ kind: "corridor", corridorId, distance });

describe("planFlee", () => {
  const index = buildMazeIndex(star());

  it("uses the arrival Corridor at a Dead_End", () => {
    const last: Traversal = { corridorId: "a", fromDistance: 10, toDistance: 0, fromJunction: 2, toJunction: 1 };
    const r = planFlee(index, J(1), J(3), last);
    expect(r).toEqual({
      ok: true,
      value: {
        steps: [{ corridorId: "a", fromDistance: 0, toDistance: 10, fromJunction: 1, toJunction: 2 }],
        length: 10,
      },
    });
  });

  it("excludes the arrival Incidence and breaks ties by smaller Corridor_ID", () => {
    // Threat on the centre: every spoke end scores 10 m.
    const noLast = planFlee(index, J(2), J(2), null);
    expect(noLast.ok && noLast.value.steps[0]?.corridorId).toBe("a");
    const arrivedByA: Traversal = { corridorId: "a", fromDistance: 0, toDistance: 10, fromJunction: 1, toJunction: 2 };
    const r = planFlee(index, J(2), J(2), arrivedByA);
    expect(r.ok && r.value.steps).toEqual([
      { corridorId: "b", fromDistance: 0, toDistance: 10, fromJunction: 2, toJunction: 3 },
    ]);
  });

  it("picks the highest score at a Junction", () => {
    const r = planFlee(index, J(2), J(3), null);
    expect(r.ok && r.value.steps[0]?.corridorId).toBe("a");
  });

  it("picks the farther end Junction mid-Corridor", () => {
    const towardsTwo = planFlee(index, C("a", 3), J(1), null);
    expect(towardsTwo).toEqual({
      ok: true,
      value: {
        steps: [{ corridorId: "a", fromDistance: 3, toDistance: 10, fromJunction: null, toJunction: 2 }],
        length: 7,
      },
    });
    const towardsOne = planFlee(index, C("a", 3), J(2), null);
    expect(towardsOne.ok && towardsOne.value.steps[0]).toEqual({
      corridorId: "a",
      fromDistance: 3,
      toDistance: 0,
      fromJunction: null,
      toJunction: 1,
    });
  });

  it("breaks a mid-Corridor tie by the smaller Junction_ID", () => {
    const r = planFlee(index, C("a", 5), C("a", 5), null);
    expect(r.ok && r.value.steps[0]?.toJunction).toBe(1);
  });

  it("returns PlannerError for unknown references", () => {
    expect(planFlee(index, J(99), J(1), null).ok).toBe(false);
    expect(planFlee(index, J(1), C("zz", 1), null).ok).toBe(false);
  });

  it("is exported from the planner index with the other functions", () => {
    for (const name of ["buildMazeIndex", "planRoute", "planFlee", "pathLength", "distancesFrom", "positionToXY"]) {
      expect(typeof (api as Record<string, unknown>)[name]).toBe("function");
    }
  });
});
