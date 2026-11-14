// Shared body of "Property 12: Frightened catch scores 200 once", used by the property test
// and by the pinned regression test so both check exactly the same thing.
import fc from "fast-check";
import { expect } from "vitest";
import { frightenedSpeed, stepMetres, wolfySpeed } from "../../game/config";
import { createRound, type GameState } from "../../game/sim/state";
import { planFlee, planRoute } from "../../planner/index";
import type { Position } from "../../planner/types";
import { makeCtx, runSim } from "./sim-run";
import { syntheticMazeArb } from "./synthetic-maze";

const DEN_WAIT = 180;
const CATCH = 200;
const TREAT = 10;
const POWER_UP = 50;

const count = (flags: readonly boolean[]): number => flags.filter(Boolean).length;

export const frightenedCatchArb = syntheticMazeArb.chain((maze) =>
  fc.record({
    maze: fc.constant(maze),
    corridor: fc.constantFrom(...maze.corridors.filter((c) => c.from !== c.to && c.length >= 8)),
    gap: fc.double({ min: 0.5, max: 2.5, noNaN: true }),
    // 0: no Power_Up during Den_Wait; otherwise a fresh Frightened_Timer of `refill` taken at Tick `refillAt`.
    refillAt: fc.integer({ min: 0, max: DEN_WAIT - 1 }),
    refill: fc.integer({ min: 1, max: 480 }),
  }),
);

export type FrightenedCatchCase = fc.Value<typeof frightenedCatchArb> extends infer T ? T : never;

export function checkFrightenedCatch({
  maze,
  corridor,
  gap,
  refillAt,
  refill,
}: {
  maze: Parameters<typeof makeCtx>[0];
  corridor: { id: string; length: number };
  gap: number;
  refillAt: number;
  refill: number;
}): void {
  const ctx = makeCtx(maze);
  const round = createRound(ctx, 0);
  const woodyAt = 1;
  const initial: GameState = {
    ...round,
    screen: "playing",
    // The Treat counter is raised so that sweeping the last real Treat cannot end the Stage
    // (that rule is Property 8); this test is about the catch only.
    treatsLeft: round.treatsLeft + 100000,
    woody: {
      pos: { kind: "corridor", corridorId: corridor.id, distance: woodyAt },
      dir: 1,
      heading: { x: 1, y: 0 },
      arrivedBy: null,
    },
    wolfy: {
      pos: { kind: "corridor", corridorId: corridor.id, distance: Math.min(corridor.length - 0.1, woodyAt + gap) },
      plan: [],
      last: null,
    },
    timers: { ...round.timers, countdown: 0, grace: 0, frightened: 480 },
  };

  // Tick 1 is the catch. A refill (a Power_Up taken during Den_Wait) is applied after Tick `refillAt`.
  const first = runSim(ctx, initial, Math.max(1, refillAt));
  let states = [...first.states];
  if (refillAt > 0) {
    const modified: GameState = {
      ...first.final,
      timers: { ...first.final.timers, frightened: refill, replan: 0 },
    };
    states = [...states, ...runSim(ctx, modified, DEN_WAIT + 1 - refillAt).states];
  } else {
    states = [...states, ...runSim(ctx, first.final, DEN_WAIT + 1 - states.length).states];
  }
  expect(states).toHaveLength(DEN_WAIT + 1);

  const den: Position = { kind: "junction", junctionId: maze.den };
  const afterCatch = states[0]!;
  const base = TREAT * count(afterCatch.treatsEaten) + POWER_UP * count(afterCatch.powerUpsTaken);

  // Tick 1: the catch (12.1, 12.2, 12.8).
  expect(afterCatch.score).toBe(CATCH + base);
  expect(afterCatch.lives).toBe(initial.lives);
  expect(afterCatch.screen).toBe("playing");
  expect(afterCatch.timers.frightened).toBe(0);
  expect(afterCatch.resetEpoch).toBe(initial.resetEpoch);

  // Ticks 1 to 180: Wolfy waits in the Den (12.2, 12.3), no second award, no life lost (12.6, 12.8).
  for (let i = 1; i <= DEN_WAIT; i++) {
    const s = states[i - 1]!;
    // The timer runs down in the Tick of the catch, so 180 Ticks of waiting leave 180 - i.
    expect(s.timers.denWait).toBe(DEN_WAIT - i);
    expect(s.wolfy.pos).toEqual(den);
    expect(s.wolfy.plan).toHaveLength(0);
    expect(s.lives).toBe(initial.lives);
    expect(s.screen).toBe("playing");
    expect(s.score).toBe(CATCH + TREAT * count(s.treatsEaten) + POWER_UP * count(s.powerUpsTaken));
  }

  // Release (12.4, 12.5): replan is due at once, in the mode of the running Frightened_Timer.
  const atEnd = states[DEN_WAIT - 1]!;
  expect(atEnd.timers.replan).toBe(0);
  const released = states[DEN_WAIT]!;
  const woodyCaught =
    released.score !==
    atEnd.score +
      TREAT * (count(released.treatsEaten) - count(atEnd.treatsEaten)) +
      POWER_UP * (count(released.powerUpsTaken) - count(atEnd.powerUpsTaken));
  if (woodyCaught || released.lives !== atEnd.lives || released.screen !== "playing") return; // Woody met Wolfy at the Den on release: covered by Properties 10 and 12 itself
  // A Power_Up that Woody takes in the release Tick itself starts a fresh Frightened_Timer before
  // Wolfy replans in that Tick (step.ts, 8.x), so Wolfy is then released frightened.
  const tookPowerUpOnRelease = count(released.powerUpsTaken) > count(atEnd.powerUpsTaken);
  const wasFrightened = atEnd.timers.frightened > 0 || tookPowerUpOnRelease;
  const woodyPos = released.woody.pos;
  const plan = wasFrightened ? planFlee(ctx.index, den, woodyPos, null) : planRoute(ctx.index, den, woodyPos);
  expect(plan.ok).toBe(true);
  if (!plan.ok || plan.value.steps.length === 0) return;
  const speed = wasFrightened ? frightenedSpeed(ctx.config) : wolfySpeed(ctx.config);
  const firstStep = plan.value.steps[0]!;
  expect(stepMetres(ctx.config, speed)).toBeLessThan(8);
  // Wolfy is released: it has left the Den along the first step of the plan of the right mode.
  expect(released.wolfy.pos.kind).toBe("corridor");
  if (released.wolfy.pos.kind === "corridor") expect(released.wolfy.pos.corridorId).toBe(firstStep.corridorId);
}
