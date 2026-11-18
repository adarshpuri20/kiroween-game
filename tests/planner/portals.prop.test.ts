// Task 8.10. Validates: Requirements 27.4, 27.5
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { generateMaze } from "../../maze/generate";
import type { Graph } from "../../maze/graph-types";
import type { Maze } from "../../maze/types";
import { distancesFrom } from "../../planner/distances";
import { buildMazeIndex, isPortalIncidence, portalId, type MazeIndex } from "../../planner/maze-index";
import { pathLength } from "../../planner/path-length";
import { planFlee } from "../../planner/plan-flee";
import { planRoute } from "../../planner/plan-route";
import { PORTAL_LENGTH_MM } from "../../planner/types";
import type { PortalLink, Position } from "../../planner/types";
import { GASLAMP_PRESET } from "../maze/support/gaslamp";
import { crossWithBothAxes, gridWithWestEastStubs } from "../support/portal-mazes";
import { lineWithPortal } from "../support/portal-line-maze";
import { propConfig } from "../support/prop-config";

const J = (junctionId: number): Position => ({ kind: "junction", junctionId });
type Side = PortalLink["fromSide"];

function baseMaze(junctions: Maze["junctions"], corridors: Maze["corridors"]): Maze {
  return {
    generatorVersion: "t",
    attribution: "t",
    neighbourhoodId: "t",
    seed: 0,
    bbox: { south: 0, west: 0, north: 1, east: 1 },
    origin: { lat: 0, lon: 0 },
    junctions,
    corridors,
    treats: [],
    powerUps: [],
    puppyStart: junctions[0]?.id ?? 0,
    den: junctions[0]?.id ?? 0,
  };
}

function fromGraph(graph: Graph, links: PortalLink[]): Maze {
  const junctions = [...graph.junctions.values()].map((j) => ({ id: j.id, x: j.x, y: j.y }));
  const corridors = graph.corridors.map((c, i) => ({
    id: `g${i}`,
    from: c.a,
    to: c.b,
    length: c.lengthMm / 1000,
    polyline: c.vertices.map((v): [number, number] => [v.x, v.y]),
  }));
  return { ...baseMaze(junctions, corridors), portals: links };
}

const grid = gridWithWestEastStubs();
const cross = crossWithBothAxes();
const gaslamp = generateMaze(GASLAMP_PRESET, 0);
if (!gaslamp.ok) throw new Error("Gaslamp must generate");

const FIXTURES: Maze[] = [
  lineWithPortal(true),
  lineWithPortal(false),
  fromGraph(grid.graph, [{ from: 10, to: 11, fromSide: "west", toSide: "east" }]),
  fromGraph(cross.graph, [
    { from: 20, to: 21, fromSide: "west", toSide: "east" },
    { from: 22, to: 23, fromSide: "south", toSide: "north" },
  ]),
  gaslamp.value,
];

/** Per-maze data built once: both indexes and a cache of Dijkstra tables. */
type Ctx = { maze: Maze; withP: MazeIndex; without: MazeIndex; ids: number[]; dist: Map<number, Map<number, number>> };
function makeCtx(maze: Maze): Ctx {
  return {
    maze,
    withP: buildMazeIndex(maze),
    without: buildMazeIndex(maze, { portals: false }),
    ids: maze.junctions.map((j) => j.id),
    dist: new Map(),
  };
}
const CTXS = FIXTURES.map(makeCtx);

const distTo = (c: Ctx, b: number): Map<number, number> => {
  let m = c.dist.get(b);
  if (!m) {
    const d = distancesFrom(c.withP, J(b));
    if (!d.ok) throw new Error("distances");
    m = d.value;
    c.dist.set(b, m);
  }
  return m;
};

/** Random tree of 3..12 junctions; some leaves are paired into valid portal links. */
const syntheticMaze = fc
  .record({
    n: fc.integer({ min: 3, max: 12 }),
    parents: fc.array(fc.nat(1000), { minLength: 12, maxLength: 12 }),
    ys: fc.array(fc.integer({ min: -40, max: 40 }), { minLength: 12, maxLength: 12 }),
    order: fc.shuffledSubarray([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], { minLength: 12, maxLength: 12 }),
    linkCount: fc.integer({ min: 0, max: 3 }),
    sides: fc.array(fc.constantFrom<Side>("north", "east", "south", "west"), { minLength: 6, maxLength: 6 }),
  })
  .map(({ n, parents, ys, order, linkCount, sides }): Maze => {
    const junctions = Array.from({ length: n }, (_, i) => ({ id: i + 1, x: i * 20, y: ys[i] as number }));
    const degree = new Array<number>(n).fill(0);
    const corridors: Maze["corridors"] = [];
    for (let i = 1; i < n; i++) {
      const p = (parents[i] as number) % i;
      const a = junctions[p]!;
      const b = junctions[i]!;
      degree[p]!++;
      degree[i]!++;
      corridors.push({
        id: `s${i}`,
        from: a.id,
        to: b.id,
        length: Math.hypot(a.x - b.x, a.y - b.y),
        polyline: [[a.x, a.y], [b.x, b.y]],
      });
    }
    const leaves = order.filter((i) => i < n && degree[i] === 1).map((i) => i + 1);
    const portals: PortalLink[] = [];
    for (let k = 0; k < linkCount && 2 * k + 1 < leaves.length; k++) {
      portals.push({
        from: leaves[2 * k] as number,
        to: leaves[2 * k + 1] as number,
        fromSide: sides[2 * k] as Side,
        toSide: sides[2 * k + 1] as Side,
      });
    }
    const maze = baseMaze(junctions, corridors);
    if (portals.length > 0) maze.portals = portals;
    return maze;
  });

/** Steps are contiguous and the last one ends at the target junction. */
function replay(steps: ReadonlyArray<{ fromJunction: number | null; toJunction: number | null }>, from: number, to: number): void {
  let at: number | null = from;
  steps.forEach((s, i) => {
    expect(s.fromJunction).toBe(at);
    at = s.toJunction;
    const next = steps[i + 1];
    if (next) expect(next.fromJunction).toBe(s.toJunction);
  });
  if (steps.length > 0) expect(at).toBe(to);
}

const pick = (c: Ctx, k: number): number => c.ids[k % c.ids.length] as number;

function checkMaze(c: Ctx, i: number, k: number, corridorPick: number, mm: number): void {
  const links = c.maze.portals ?? [];
  const a = pick(c, i);
  const b = pick(c, k);

  // Each link: exactly two symmetric 1000 mm incidences.
  expect(c.withP.portals.size).toBe(links.length);
  for (const link of links) {
    const id = portalId(link);
    const at = (j: number) => (c.withP.incident.get(j) ?? []).filter((x) => x.corridorId === id);
    expect(at(link.from)).toHaveLength(1);
    expect(at(link.to)).toHaveLength(1);
    expect(at(link.from)[0]).toMatchObject({ end: "start", other: link.to, lengthMm: PORTAL_LENGTH_MM });
    expect(at(link.to)[0]).toMatchObject({ end: "end", other: link.from, lengthMm: PORTAL_LENGTH_MM });
  }

  // Index equality: no links, or links switched off, gives the old (portal-free) index.
  const { portals: _drop, ...stripped } = c.maze;
  const old = buildMazeIndex(stripped as Maze);
  expect(c.without.incident).toEqual(old.incident);
  expect(c.without.corridors).toEqual(old.corridors);
  expect(c.without.treatsByCorridor).toEqual(old.treatsByCorridor);
  expect(c.without.powerUpAt).toEqual(old.powerUpAt);
  expect(c.without.portals.size).toBe(0);
  if (links.length === 0) {
    expect(c.withP.incident).toEqual(old.incident);
    expect(c.withP.portals.size).toBe(0);
  }

  // pathLength with links <= without, for junction and mid-corridor positions.
  const corridors = c.maze.corridors;
  const cor = corridors[corridorPick % corridors.length]!;
  const mid: Position = { kind: "corridor", corridorId: cor.id, distance: (cor.length * (1 + (mm % 98))) / 100 };
  for (const [p, q] of [[J(a), J(b)], [mid, J(b)], [J(a), mid]] as [Position, Position][]) {
    const x = pathLength(c.withP, p, q);
    const y = pathLength(c.without, p, q);
    expect(x.ok && y.ok).toBe(true);
    if (x.ok && y.ok) expect(x.value).toBeLessThanOrEqual(y.value + 1e-9);
  }

  // planRoute: contiguous, ends at the target, equals the Dijkstra distance in whole mm.
  const r = planRoute(c.withP, J(a), J(b));
  expect(r.ok).toBe(true);
  if (r.ok) {
    replay(r.value.steps, a, b);
    expect(Math.round(r.value.length * 1000)).toBe(distTo(c, b).get(a));
    expect(planRoute(c.withP, J(a), J(b))).toEqual(r);
  }

  // planFlee: a portal step only from a junction that has the portal incidence.
  const f = planFlee(c.withP, J(a), J(b), null);
  if (f.ok) {
    const first = f.value.steps[0];
    if (first && first.corridorId.startsWith("portal:")) {
      expect((c.withP.incident.get(a) ?? []).some(isPortalIncidence)).toBe(true);
      expect(first.fromJunction).toBe(a);
    }
    for (const s of f.value.steps) {
      if (s.corridorId.startsWith("portal:")) expect(c.withP.portals.has(s.corridorId)).toBe(true);
    }
  }
  const fw = planFlee(c.without, J(a), J(b), null);
  if (fw.ok) expect(fw.value.steps.every((s) => !s.corridorId.startsWith("portal:"))).toBe(true);
}

describe("Property 30: portal links are edges for the planner", () => {
  const name = "Feature: characters-feel-world, Property 30: portal links are edges for the planner";

  it("holds on the fixtures, the line maze and Gaslamp", () => {
    fc.assert(
      fc.property(fc.nat(CTXS.length - 1), fc.nat(5000), fc.nat(5000), fc.nat(5000), fc.nat(5000), (m, i, k, cp, mm) =>
        checkMaze(CTXS[m] as Ctx, i, k, cp, mm),
      ),
      propConfig(name),
    );
  });

  it("holds on synthetic mazes with random links over degree-1 junctions", () => {
    fc.assert(
      fc.property(syntheticMaze, fc.nat(5000), fc.nat(5000), fc.nat(5000), fc.nat(5000), (maze, i, k, cp, mm) =>
        checkMaze(makeCtx(maze), i, k, cp, mm),
      ),
      propConfig(name),
    );
  });
});
