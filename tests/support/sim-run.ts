// Shared helpers for Simulation property tests (tasks 7.2 to 7.11).
//
//   makeCtx(maze, config?)        -> SimContext (Maze + MazeIndex + config)
//   runSim(ctx, initial, ticks)   -> { states, effects, final }, one entry per Tick
//   tickEventsArb / simEventsArb  -> event sequence arbitraries (1 to 600 Ticks, 0 to 2 events each)
//   deepFreeze(value)             -> freezes plain data recursively (also Map and Set contents)
//
// `runSim` freezes the initial state, the context and every state `step` returns, so any
// in-place mutation by the Simulation throws a TypeError (ES modules are strict mode).

import fc from "fast-check";
import { DEFAULT_CONFIG, type GameConfig } from "../../game/config";
import type { Dir, InputEvent } from "../../game/sim/events";
import type { Effect, GameState, SimContext } from "../../game/sim/state";
import { step } from "../../game/sim/step";
import type { Maze } from "../../maze/types";
import { buildMazeIndex } from "../../planner/maze-index";

/** Maximum Ticks in a generated event sequence. */
export const MAX_SIM_TICKS = 600;

/** Recursively freezes `value` (objects, arrays, and the keys and values of Map and Set). Returns it. */
export function deepFreeze<T>(value: T): T {
  const seen = new Set<object>();
  const visit = (v: unknown): void => {
    if (v === null || typeof v !== "object" || seen.has(v)) return;
    seen.add(v);
    if (v instanceof Map) {
      for (const [k, x] of v) {
        visit(k);
        visit(x);
      }
    } else if (v instanceof Set) {
      for (const x of v) visit(x);
    }
    for (const key of Reflect.ownKeys(v)) visit((v as Record<PropertyKey, unknown>)[key]);
    Object.freeze(v);
  };
  visit(value);
  return value;
}

/** Builds a SimContext for `maze`. The config defaults to DEFAULT_CONFIG; the result is not frozen. */
export function makeCtx(maze: Maze, config: GameConfig = DEFAULT_CONFIG): SimContext {
  return { maze, index: buildMazeIndex(maze), config };
}

export type SimRun = {
  /** State after each Tick: `states[i]` is the result of Tick `i + 1`. Length equals the Tick count. */
  states: GameState[];
  /** Effects returned by each Tick, same indexing as `states`. */
  effects: Effect[][];
  /** The initial state (frozen), so a test can compare `[initial, ...states]` pairwise. */
  initial: GameState;
  /** Last state, or `initial` when no Tick ran. */
  final: GameState;
};

/**
 * Runs `step` once per entry of `ticks`. Each entry is the list of events for that Tick.
 * A number runs that many Ticks with no events. The input state is frozen first.
 */
export function runSim(
  ctx: SimContext,
  initial: GameState,
  ticks: readonly (readonly InputEvent[])[] | number,
): SimRun {
  const perTick: readonly (readonly InputEvent[])[] =
    typeof ticks === "number" ? Array.from({ length: ticks }, () => []) : ticks;
  deepFreeze(ctx);
  deepFreeze(initial);
  const states: GameState[] = [];
  const effects: Effect[][] = [];
  let current = initial;
  for (const events of perTick) {
    const result = step(current, ctx, events);
    current = deepFreeze(result.state);
    states.push(current);
    effects.push(deepFreeze(result.effects));
  }
  return { states, effects, initial, final: current };
}

const dirArb: fc.Arbitrary<Dir> = fc.constantFrom<Dir>("up", "down", "left", "right");

/** One event: a direction, pause or blur. `playAgain` is left out; add it in the test that needs it. */
export const simEventArb: fc.Arbitrary<InputEvent> = fc.oneof(
  { weight: 4, arbitrary: dirArb.map((dir): InputEvent => ({ type: "dir", dir })) },
  { weight: 1, arbitrary: fc.constant<InputEvent>({ type: "pause" }) },
  { weight: 1, arbitrary: fc.constant<InputEvent>({ type: "blur" }) },
);

/** Events for a single Tick: 0 to 2 events. */
export const tickEventsArb: fc.Arbitrary<InputEvent[]> = fc.array(simEventArb, { minLength: 0, maxLength: 2 });

/** Event sequence: 1 to `maxTicks` (default 600) Ticks, each with 0 to 2 events. */
export function simEventsArb(maxTicks: number = MAX_SIM_TICKS): fc.Arbitrary<InputEvent[][]> {
  return fc.array(tickEventsArb, { minLength: 1, maxLength: maxTicks });
}
