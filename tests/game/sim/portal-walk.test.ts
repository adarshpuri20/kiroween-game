import { describe, expect, it } from "vitest";
import { applyBeatPlans, type BeatPlans } from "../../../game/sim/apply-plans";
import { isCatch } from "../../../game/sim/catch";
import { advanceMonster, moveAlongPlan } from "../../../game/sim/monsters";
import { startingMonster } from "../../../game/sim/monster-state";
import { buildSnapshot } from "../../../game/sim/snapshot";
import { createRound, type GameState, type WoodyState } from "../../../game/sim/state";
import { advanceWoody } from "../../../game/sim/woody";
import { portalId } from "../../../planner/maze-index";
import type { MonsterPlan } from "../../../planner/monster-types";
import type { Traversal } from "../../../planner/types";
import { lineWithPortal } from "../../support/portal-line-maze";
import { MAZES, OUT, atStub, ctxOf, empty, gaslamp, J } from "../../support/portal-walk-support";

describe("Woody through a portal", () => {
  for (const { name, maze } of MAZES) {
    const ctx = ctxOf(maze);
    for (const link of maze.portals ?? []) {
      for (const dirFrom of [true, false]) {
        const start = dirFrom ? link.from : link.to;
        const exit = dirFrom ? link.to : link.from;
        const side = dirFrom ? link.fromSide : link.toSide;
        it(`${name}: wraps ${start} to ${exit} in the same tick, spends no budget, leaves along the street`, () => {
          const budget = 0.5;
          const r = advanceWoody({ woody: atStub(start, OUT[side]), input: null, ...empty(maze) }, ctx, budget);
          expect(r.travelled).toBeCloseTo(budget, 9);
          const pos = r.woody.pos;
          expect(pos.kind).toBe("corridor");
          if (pos.kind !== "corridor") return;
          expect(pos.corridorId.startsWith("portal:")).toBe(false);
          const c = ctx.index.corridors.get(pos.corridorId)!.corridor;
          expect([c.from, c.to]).toContain(exit);
          const fromStart = c.from === exit;
          expect(pos.distance).toBeCloseTo(fromStart ? budget : c.length - budget, 6);
          expect(r.woody.arrivedBy).toBeNull();
        });
      }
    }
  }

  it("a press outward returns through the portal once, with no bounce loop", () => {
    const maze = lineWithPortal(true);
    const ctx = ctxOf(maze);
    // At J1 having arrived west along A; press "left" (outward) wraps to J4, then leaves along C.
    const w: WoodyState = {
      pos: J(1), dir: -1, heading: { x: -1, y: 0 }, arrivedBy: { corridorId: "A", end: "start" }, trail: [],
    };
    const r = advanceWoody({ woody: w, input: "left", ...empty(maze) }, ctx, 3);
    expect(r.input).toBeNull();
    expect(r.travelled).toBeCloseTo(3, 9);
    expect(r.woody.pos).toEqual({ kind: "corridor", corridorId: "C", distance: 7 });
    expect(r.woody.heading).toEqual({ x: -1, y: 0 });
  });

  it("stops at the partner junction (never on a virtual corridor) when the budget is zero after the wrap", () => {
    const maze = lineWithPortal(true);
    const ctx = ctxOf(maze);
    const r = advanceWoody({ woody: atStub(1, { x: -1, y: 0 }), input: null, ...empty(maze) }, ctx, 1e-12);
    expect(r.woody.pos.kind === "corridor" && r.woody.pos.corridorId.startsWith("portal:")).toBe(false);
  });

  it("is deterministic", () => {
    const maze = lineWithPortal(true);
    const ctx = ctxOf(maze);
    const run = () => advanceWoody({ woody: atStub(1, { x: -1, y: 0 }), input: null, ...empty(maze) }, ctx, 4);
    expect(run()).toEqual(run());
  });
});

describe("monsters through a portal", () => {
  const maze = lineWithPortal(true);
  const ctx = ctxOf(maze);
  const link = maze.portals![0]!;
  const pid = portalId(link);
  const portalStep: Traversal = { corridorId: pid, fromDistance: 0, toDistance: 1, fromJunction: 1, toJunction: 4 };
  const stepC: Traversal = { corridorId: "C", fromDistance: 10, toDistance: 0, fromJunction: 4, toJunction: 3 };
  const wolfy = { ...startingMonster("wolfy", ctx), released: true, pos: J(1) };

  it("consumes a portal step whole at no cost and lands on the partner junction", () => {
    const m = moveAlongPlan({ ...wolfy, plan: [portalStep] }, 0.001);
    expect(m.pos).toEqual(J(4));
    expect(m.plan).toEqual([]);
    expect(m.last).toEqual(portalStep);
  });

  it("continues along the next step with the full budget", () => {
    const m = moveAlongPlan({ ...wolfy, plan: [portalStep, stepC] }, 2);
    expect(m.pos).toEqual({ kind: "corridor", corridorId: "C", distance: 8 });
    expect(m.last).toEqual(portalStep);
  });

  it("advanceMonster follows a plan through the wrap in one tick", () => {
    const world = buildSnapshot(createRound(ctx, 0), ctx);
    const m = advanceMonster({ ...wolfy, plan: [portalStep, stepC] }, world, false, ctx);
    expect(m.pos.kind).toBe("corridor");
    expect(m.pos.kind === "corridor" && m.pos.corridorId).toBe("C");
  });
});

describe("applyBeatPlans with portal ids", () => {
  const maze = lineWithPortal(true); // den is J3
  const ctx = ctxOf(maze);
  const stepC: Traversal = { corridorId: "C", fromDistance: 0, toDistance: 10, fromJunction: 3, toJunction: 4 };
  const portalStep: Traversal = { corridorId: "portal:1-4", fromDistance: 0, toDistance: 1, fromJunction: 4, toJunction: 1 };
  const bogus: Traversal = { corridorId: "nope", fromDistance: 0, toDistance: 10, fromJunction: 3, toJunction: 4 };
  const mplan = (steps: Traversal[]): MonsterPlan => ({
    plan: { steps, length: 11 }, destination: J(1), mode: "normal", charging: false, intentKind: "following", intent: "x",
  });
  const state = (): GameState => {
    const round = createRound(ctx, 0);
    return { ...round, screen: "playing", monsters: round.monsters.map((m, i) => (i === 0 ? { ...m, released: true } : m)) };
  };
  const bp = (p: MonsterPlan): BeatPlans => ({ beatIndex: 0, resetEpoch: 0, plans: [p, null, null, null] });

  it("accepts a plan whose steps are a known corridor and a known portal", () => {
    const out = applyBeatPlans(state(), ctx, bp(mplan([stepC, portalStep])));
    expect(out.monsters[0]!.plan).toEqual([stepC, portalStep]);
  });

  it("rejects a plan with an unknown step id and plans locally", () => {
    const out = applyBeatPlans(state(), ctx, bp(mplan([bogus, portalStep])));
    const steps = out.monsters[0]!.plan;
    expect(steps.some((s) => s.corridorId === "nope")).toBe(false);
    expect(steps.every((s) => ctx.index.corridors.has(s.corridorId) || ctx.index.portals.has(s.corridorId))).toBe(true);
  });

  it("rejects a portal id that this Maze does not have", () => {
    const ghost: Traversal = { ...portalStep, corridorId: "portal:7-8" };
    const out = applyBeatPlans(state(), ctx, bp(mplan([stepC, ghost])));
    expect(out.monsters[0]!.plan.some((s) => s.corridorId === "portal:7-8")).toBe(false);
  });
});

describe("catches across the map", () => {
  for (const { name, maze } of MAZES) {
    const ctx = ctxOf(maze);
    for (const link of maze.portals ?? []) {
      it(`${name}: actors at ${link.from} and ${link.to} (1 m apart by path) never catch`, () => {
        expect(isCatch(ctx.index, J(link.from), J(link.to), ctx.config.catchRadius)).toBe(false);
      });
    }
  }
});

describe("Gaslamp pair", () => {
  // Old (1.1.0): the west-east link 10040852408 to 10717988842 (the only link). New (1.2.0): that end is gone.
  it("has the east-west link 5757928693 to 10040852408 among its three links", () => {
    const links = gaslamp.value.portals ?? [];
    expect(links).toHaveLength(3);
    expect(links).toContainEqual({ from: 5757928693, to: 10040852408, fromSide: "east", toSide: "west" });
  });
});
