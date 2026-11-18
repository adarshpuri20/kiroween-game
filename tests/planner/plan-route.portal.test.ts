// Task 8.9: planRoute, distances and pathLength through wrap links. Validates: Requirements 27.5
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { generateMaze } from "../../maze/generate";
import { distancesFrom } from "../../planner/distances";
import { buildMazeIndex, isPortalIncidence } from "../../planner/maze-index";
import { pathLength } from "../../planner/path-length";
import { planRoute } from "../../planner/plan-route";
import type { Plan, Position } from "../../planner/types";
import { GASLAMP_PRESET } from "../maze/support/gaslamp";
import { lineWithPortal } from "../support/portal-line-maze";
import { MAZES } from "../support/portal-walk-support";

const withP = buildMazeIndex(lineWithPortal(true));
const without = buildMazeIndex(lineWithPortal(false));
const J = (junctionId: number): Position => ({ kind: "junction", junctionId });

/** Replays a plan: steps are contiguous and the last one ends at the target. */
function replay(plan: Plan, start: Position, target: Position): void {
  let at: number | null = start.kind === "junction" ? start.junctionId : null;
  plan.steps.forEach((s, i) => {
    if (at !== null) expect(s.fromJunction).toBe(at);
    else if (i === 0) expect(s.fromJunction).toBeNull();
    at = s.toJunction;
    const next = plan.steps[i + 1];
    if (next) expect(next.fromJunction).toBe(s.toJunction);
  });
  const last = plan.steps[plan.steps.length - 1];
  if (!last) return;
  if (target.kind === "junction") expect(last.toJunction).toBe(target.junctionId);
  else {
    expect(last.toJunction).toBeNull();
    expect(last.corridorId).toBe(target.corridorId);
    expect(last.toDistance).toBeCloseTo(target.distance, 9);
  }
}

describe("planRoute across the wrap on every portal maze (line, grid, cross, Gaslamp)", () => {
  for (const { name, maze } of MAZES) {
    it(`${name}: the route between a link's ends is the 1 m wrap, and longer without the link`, () => {
      const linked = buildMazeIndex(maze);
      const plain = buildMazeIndex(maze, { portals: false });
      for (const l of maze.portals ?? []) {
        const r = planRoute(linked, J(l.from), J(l.to));
        expect(r.ok).toBe(true);
        if (!r.ok) return;
        expect(r.value.length).toBe(1);
        expect(r.value.steps).toHaveLength(1);
        expect(isPortalIncidence(r.value.steps[0]!)).toBe(true);
        const p = planRoute(plain, J(l.from), J(l.to));
        // The fixtures may be disconnected without the link; a found route must be longer than the wrap.
        if (p.ok) expect(p.value.length).toBeGreaterThan(1);
      }
    });
  }
});

describe("planner through portals", () => {
  it("distancesFrom treats the portal as a 1000 mm edge", () => {
    const d = distancesFrom(withP, J(1));
    expect(d.ok && d.value.get(4)).toBe(1000);
    expect(d.ok && d.value.get(3)).toBe(11000);
    const plain = distancesFrom(without, J(1));
    expect(plain.ok && plain.value.get(4)).toBe(30000);
  });

  it("planRoute emits a portal Traversal with distances 0 and 1", () => {
    const r = planRoute(withP, J(1), J(4));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.steps).toEqual([
      { corridorId: "portal:1-4", fromDistance: 0, toDistance: 1, fromJunction: 1, toJunction: 4 },
    ]);
    expect(r.value.length).toBe(1);
  });

  it("the return trip uses the portal too, also 0 to 1, from the far junction", () => {
    const r = planRoute(withP, J(4), J(1));
    expect(r.ok && r.value.steps).toEqual([
      { corridorId: "portal:1-4", fromDistance: 0, toDistance: 1, fromJunction: 4, toJunction: 1 },
    ]);
  });

  it("routes a mid-corridor start through the portal to a mid-corridor target", () => {
    const start: Position = { kind: "corridor", corridorId: "A", distance: 2 };
    const target: Position = { kind: "corridor", corridorId: "C", distance: 8 };
    const r = planRoute(withP, start, target);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.steps.map((s) => s.corridorId)).toEqual(["A", "portal:1-4", "C"]);
    expect(r.value.length).toBe(2 + 1 + 2);
    replay(r.value, start, target);
  });

  it("pathLength with portals is never more than without (random positions)", () => {
    const pos = fc.oneof(
      fc.constantFrom(1, 2, 3, 4).map(J),
      fc.tuple(fc.constantFrom("A", "B", "C"), fc.integer({ min: 1, max: 9999 })).map(
        ([corridorId, mm]): Position => ({ kind: "corridor", corridorId, distance: mm / 1000 }),
      ),
    );
    fc.assert(
      fc.property(pos, pos, (a, b) => {
        const x = pathLength(withP, a, b);
        const y = pathLength(without, a, b);
        expect(x.ok && y.ok).toBe(true);
        if (x.ok && y.ok) expect(x.value).toBeLessThanOrEqual(y.value);
      }),
      { numRuns: 200 },
    );
  });

  // Plan.length is millimetres / 1000, so length * 1000 can miss the integer by float noise
  // (e.g. 522712.99999999994). The oracle compares whole millimetres.
  const gaslamp = generateMaze(GASLAMP_PRESET, 0);
  if (!gaslamp.ok) throw new Error("Gaslamp must generate");
  const gIdx = buildMazeIndex(gaslamp.value);
  const gIds = gaslamp.value.junctions.map((j) => j.id);
  const gDist = new Map<number, Map<number, number>>();
  const distTo = (b: number): Map<number, number> => {
    let m = gDist.get(b);
    if (!m) {
      const d = distancesFrom(gIdx, J(b));
      if (!d.ok) throw new Error("distances");
      m = d.value;
      gDist.set(b, m);
    }
    return m;
  };
  const checkPair = (from: number, to: number): void => {
    const a = J(from);
    const b = J(to);
    const r = planRoute(gIdx, a, b);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    replay(r.value, a, b);
    expect(Math.round(r.value.length * 1000)).toBe(distTo(to).get(from));
    expect(planRoute(gIdx, a, b)).toEqual(r);
  };

  it("plan replay is contiguous, ends at the target, length equals the Dijkstra distance, and is deterministic", () => {
    fc.assert(
      fc.property(fc.nat(gIds.length - 1), fc.nat(gIds.length - 1), (i, k) =>
        checkPair(gIds[i] as number, gIds[k] as number),
      ),
      { numRuns: 200 },
    );
  });

  it("fixed cases: pairs whose length * 1000 is off by float noise still equal the Dijkstra millimetres", () => {
    checkPair(49282609, 49112937);
    checkPair(49746189, 49112939);
    checkPair(2808094569, 49112939);
    checkPair(49746191, 49282606);
    checkPair(49080848, 49282607);
    checkPair(49282610, 49282607);
  });

  it("Gaslamp: the portal makes some routes use it, and the planner sees the incidence", () => {
    const g = generateMaze(GASLAMP_PRESET, 0);
    if (!g.ok) throw new Error("Gaslamp must generate");
    const idx = buildMazeIndex(g.value);
    const link = g.value.portals?.[0];
    expect(link).toBeDefined();
    if (!link) return;
    const r = planRoute(idx, J(link.from), J(link.to));
    expect(r.ok && r.value.length).toBe(1);
    expect(idx.incident.get(link.from)?.some(isPortalIncidence)).toBe(true);
  });

  it("a portal-free index (the game's setting until task 8.11) never plans a portal step", () => {
    const g = generateMaze(GASLAMP_PRESET, 0);
    if (!g.ok) throw new Error("Gaslamp must generate");
    const link = g.value.portals?.[0];
    if (!link) throw new Error("Gaslamp has a portal");
    const idx = buildMazeIndex(g.value, { portals: false });
    const r = planRoute(idx, J(link.from), J(link.to));
    expect(r.ok && r.value.steps.every((s) => !s.corridorId.startsWith("portal:"))).toBe(true);
    expect(r.ok && r.value.length).toBeGreaterThan(1);
  });
});
