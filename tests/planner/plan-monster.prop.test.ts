// Feature: monster-agents, Properties 1, 2, 3, 6 and 10 (flee part) for planMonster
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { Maze } from "../../maze/types";
import { buildMazeIndex } from "../../planner/maze-index";
import type { MonsterPlan, MonsterView, WorldSnapshot } from "../../planner/monster-types";
import { monsterPlansEqual } from "../../planner/plan-equal";
import { planFlee } from "../../planner/plan-flee";
import { planMonster } from "../../planner/plan-monster";
import { planRoute } from "../../planner/plan-route";
import type { Plan, PlannerError, Position } from "../../planner/types";
import { floydWarshall, referenceShortestMm } from "../support/oracles";
import { propConfig } from "../support/prop-config";
import { snapshotArb } from "../support/snapshot-arb";
import type { SnapshotCase } from "../support/snapshot-arb";

function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const v of Object.values(value as object)) deepFreeze(v);
  }
  return value;
}

function clone<T>(v: T): T {
  return structuredClone(v);
}

function endJunction(maze: Maze, corridorId: string, distance: number): number | null {
  const c = maze.corridors.find((x) => x.id === corridorId);
  if (!c) return null;
  if (Math.abs(distance) <= 1e-9) return c.from;
  if (Math.abs(distance - c.length) <= 1e-9) return c.to;
  return null;
}

/** Null when the plan is a valid chain starting at `start`; otherwise a message. */
function chainProblem(maze: Maze, start: Position, plan: Plan): string | null {
  let sum = 0;
  for (const [i, s] of plan.steps.entries()) {
    const c = maze.corridors.find((x) => x.id === s.corridorId);
    if (!c) return `step ${i}: unknown corridor ${s.corridorId}`;
    for (const d of [s.fromDistance, s.toDistance]) {
      if (d < -1e-9 || d > c.length + 1e-9) return `step ${i}: distance ${d} outside corridor`;
    }
    if (s.fromJunction !== null && endJunction(maze, s.corridorId, s.fromDistance) !== s.fromJunction) {
      return `step ${i}: fromJunction mismatch`;
    }
    if (s.toJunction !== null && endJunction(maze, s.corridorId, s.toDistance) !== s.toJunction) {
      return `step ${i}: toJunction mismatch`;
    }
    if (i > 0) {
      const prev = plan.steps[i - 1]!;
      if (prev.toJunction === null || prev.toJunction !== s.fromJunction) return `step ${i}: chain broken`;
    }
    sum += Math.abs(s.toDistance - s.fromDistance);
  }
  const first = plan.steps[0];
  if (first) {
    if (start.kind === "junction") {
      if (first.fromJunction !== start.junctionId) return "first step does not start at the monster";
    } else if (first.corridorId !== start.corridorId || Math.abs(first.fromDistance - start.distance) > 1e-9) {
      return "first step does not start at the monster";
    }
  } else if (plan.length !== 0) {
    return "empty plan with non-zero length";
  }
  if (Math.abs(plan.length - sum) > 0.001 + 1e-9) return `length ${plan.length} differs from step sum ${sum}`;
  return null;
}

function run(c: SnapshotCase, labels?: ReadonlyMap<number, string>) {
  return planMonster(c.personality, buildMazeIndex(c.maze), c.self, c.world, labels);
}

describe("Property 1: planMonster is deterministic and does not mutate", () => {
  /** **Validates: Requirements 1.2, 1.6** */
  it("equal arguments give equal results, frozen inputs are unchanged", () => {
    fc.assert(
      fc.property(snapshotArb, (c) => {
        const index = buildMazeIndex(c.maze);
        const a = planMonster(c.personality, index, c.self, c.world);
        const b = planMonster(c.personality, index, c.self, c.world);
        expect(b).toEqual(a);
        if (a.ok && b.ok) expect(monsterPlansEqual(a.value, b.value)).toBe(true);

        const selfCopy = clone(c.self);
        const worldCopy = clone(c.world);
        deepFreeze(c.self);
        deepFreeze(c.world);
        const frozen = planMonster(c.personality, index, c.self, c.world);
        expect(frozen).toEqual(a);
        expect(c.self).toEqual(selfCopy);
        expect(c.world).toEqual(worldCopy);
      }),
      propConfig("monster-agents, Property 1: planMonster is deterministic and does not mutate"),
    );
  });
});

describe("Property 2: every Monster_Plan is a valid chain", () => {
  /** **Validates: Requirements 1.3, 1.4** */
  it("chain starts at the monster, is on real corridors, and the length matches", () => {
    const seen = new Set<string>();
    fc.assert(
      fc.property(snapshotArb, (c) => {
        const r = run(c);
        if (!r.ok) throw new Error(`planMonster failed: ${JSON.stringify(r.error)}`);
        seen.add(c.personality);
        const problem = chainProblem(c.maze, c.self.pos, r.value.plan);
        if (problem !== null) throw new Error(problem);
        expect(r.value.intent.length).toBeLessThanOrEqual(40);
      }),
      { ...propConfig("monster-agents, Property 2: every Monster_Plan is a valid chain"), numRuns: 200 },
    );
    expect(seen.size).toBe(4);
  });
});

type Fault = {
  where: "self" | "woody" | "trail" | "other";
  bad: "junction" | "corridor" | "distance" | "negative";
};

function badPosition(c: SnapshotCase, bad: Fault["bad"]): { pos: Position; error: Partial<PlannerError> } {
  const corridor = c.maze.corridors[0]!;
  switch (bad) {
    case "junction":
      return { pos: { kind: "junction", junctionId: 987654 }, error: { kind: "unknown-junction" } };
    case "corridor":
      return { pos: { kind: "corridor", corridorId: "no-such", distance: 1 }, error: { kind: "unknown-corridor" } };
    case "distance":
      return {
        pos: { kind: "corridor", corridorId: corridor.id, distance: corridor.length + 5 },
        error: { kind: "distance-out-of-range", corridorId: corridor.id },
      };
    default:
      return {
        pos: { kind: "corridor", corridorId: corridor.id, distance: -1 },
        error: { kind: "distance-out-of-range", corridorId: corridor.id },
      };
  }
}

describe("Property 3: bad references give typed errors", () => {
  /** **Validates: Requirements 1.5** */
  it("returns a PlannerError naming the bad reference and never throws", () => {
    const faultArb: fc.Arbitrary<Fault> = fc.record({
      where: fc.constantFrom("self", "woody", "trail", "other"),
      bad: fc.constantFrom("junction", "corridor", "distance", "negative"),
    });
    fc.assert(
      fc.property(snapshotArb, faultArb, (c, fault) => {
        const { pos, error } = badPosition(c, fault.bad);
        const monsters: MonsterView[] = c.world.monsters.map((m) => ({ ...m }));
        let world: WorldSnapshot = { ...c.world, monsters };
        let self: MonsterView = c.self;
        const selfSlot = monsters.findIndex((m) => m.name === c.name);
        if (fault.where === "self") {
          self = { ...c.self, pos };
          monsters[selfSlot] = self;
        } else if (fault.where === "woody") {
          world = { ...world, woody: { ...world.woody, pos } };
        } else if (fault.where === "trail") {
          world = { ...world, trail: [...world.trail, pos] };
        } else {
          const other = monsters.findIndex((m) => m.name !== c.name);
          monsters[other] = { ...monsters[other]!, pos };
        }
        const r = planMonster(c.personality, buildMazeIndex(c.maze), self, world);
        expect(r.ok).toBe(false);
        if (r.ok) return;
        expect(r.error).toMatchObject(error);
      }),
      propConfig("monster-agents, Property 3: bad references give typed errors"),
    );
  });

  it("returns invalid-snapshot for missing monsters and non-finite numbers", () => {
    fc.assert(
      fc.property(snapshotArb, (c) => {
        const index = buildMazeIndex(c.maze);
        const missing = planMonster(c.personality, index, c.self, { ...c.world, monsters: c.world.monsters.slice(1) });
        const nan = planMonster(c.personality, index, c.self, { ...c.world, beatIndex: Number.NaN });
        expect(missing.ok).toBe(false);
        expect(nan.ok).toBe(false);
        if (!missing.ok) expect(missing.error.kind).toBe("invalid-snapshot");
        if (!nan.ok) expect(nan.error.kind).toBe("invalid-snapshot");
      }),
      { ...propConfig("monster-agents, Property 3: structural faults"), numRuns: 50 },
    );
  });
});

describe("Property 6: route personalities use shortest paths", () => {
  /** **Validates: Requirements 2.3, 3.3** */
  it("normal-mode plan length equals the reference shortest path and the planRoute result", () => {
    fc.assert(
      fc.property(snapshotArb, (c) => {
        const normal: MonsterView = { ...c.self, mode: "normal" };
        const monsters = c.world.monsters.map((m) => (m.name === c.name ? normal : m));
        const world: WorldSnapshot = { ...c.world, monsters };
        const index = buildMazeIndex(c.maze);
        const r = planMonster(c.personality, index, normal, world);
        if (!r.ok) throw new Error(`planMonster failed: ${JSON.stringify(r.error)}`);
        const expectedMm = referenceShortestMm(c.maze, normal.pos, r.value.destination, floydWarshall(c.maze));
        expect(Math.round(r.value.plan.length * 1000)).toBe(expectedMm);
        const direct = planRoute(index, normal.pos, r.value.destination);
        expect(direct.ok).toBe(true);
        if (direct.ok) expect(r.value.plan).toEqual(direct.value);
        expect(r.value.mode).toBe("normal");
      }),
      propConfig("monster-agents, Property 6: route personalities use shortest paths"),
    );
  });
});

describe("Property 10 (flee part): a frightened monster flees whatever its Personality", () => {
  /** **Validates: Requirements 6.1, 6.2** */
  it("uses planFlee with Intent kind fleeing", () => {
    fc.assert(
      fc.property(snapshotArb, (c) => {
        const scared: MonsterView = { ...c.self, mode: "frightened" };
        const monsters = c.world.monsters.map((m) => (m.name === c.name ? scared : m));
        const world: WorldSnapshot = { ...c.world, monsters };
        const index = buildMazeIndex(c.maze);
        const r = planMonster(c.personality, index, scared, world);
        const flee = planFlee(index, scared.pos, world.woody.pos, scared.last);
        expect(r.ok).toBe(true);
        expect(flee.ok).toBe(true);
        if (!r.ok || !flee.ok) return;
        const plan: MonsterPlan = r.value;
        expect(plan.plan).toEqual(flee.value);
        expect(plan.intentKind).toBe("fleeing");
        expect(plan.intent).toBe("running away!");
        expect(plan.mode).toBe("frightened");
        expect(plan.charging).toBe(false);
      }),
      propConfig("monster-agents, Property 10: Intents follow fixed templates (flee part)"),
    );
  });
});
