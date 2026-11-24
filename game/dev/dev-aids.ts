// Dev-only play-test aids (task 6.4, criteria 2.19 and 2.20). main.ts loads this module by a dynamic import()
// behind `import.meta.env.DEV`, so a production build contains none of it.
//   - `window.__simProbe()`: read-only snapshot of Woody, score, treats, portals, endCaps and the last wrap.
//   - `?debug=calm`: keeps the monsters in the den by holding the Grace timer (see holdGrace); no sim rule changes.
import type { GameState, SimContext } from "../sim/state";
import { buildProbe, detectWrap, SIM_PROBE_MARKER, type SimProbe, type WrapEvent } from "./sim-probe";

/** Marker string for the production-exclusion test. */
export const CALM_MARKER = "dev-calm-hold-grace";

export type DevAids = {
  /** A round started or restarted: forget the previous round's wrap and state. */
  reset(ctx: SimContext, state: GameState): void;
  /** Every drawn frame: remembers the latest state the app holds. */
  onDraw(state: GameState): void;
  /** Every simulated tick: derives the last wrap from consecutive states. */
  onTick(prev: GameState, next: GameState): void;
  /** Calm mode: a state filter for the loop, or null when `?debug=calm` is absent. */
  afterTick(): ((state: GameState) => GameState) | null;
  probe(): SimProbe | null;
};

/** True when the query string holds `debug=calm`. */
export function isCalm(search: string): boolean {
  const query = search.startsWith("?") ? search.slice(1) : search;
  return query.split("&").some((pair) => pair === "debug=calm");
}

/**
 * Keeps Grace above zero while a round is playing. Release needs `grace === 0`, so no monster leaves the den.
 * Grace feeds nothing else (checked: only release.ts and step.ts read it), so Woody, treats and score are untouched.
 */
export function holdGrace(state: GameState): GameState {
  return state.timers.grace > 0 ? state : { ...state, timers: { ...state.timers, grace: 1 } };
}

export function createDevAids(search: string, target?: { __simProbe?: () => SimProbe | null }): DevAids {
  let ctx: SimContext | null = null;
  let latest: GameState | null = null;
  let lastWrap: WrapEvent | null = null;
  const calm = isCalm(search);

  const aids: DevAids = {
    reset(c, state) {
      ctx = c;
      latest = state;
      lastWrap = null;
    },
    onDraw(state) {
      latest = state;
    },
    onTick(prev, next) {
      if (ctx === null) return;
      const w = detectWrap(ctx, prev, next);
      if (w !== null) lastWrap = w;
    },
    afterTick: () => (calm ? holdGrace : null),
    probe: () => (ctx === null || latest === null ? null : buildProbe(ctx, latest, lastWrap)),
  };
  if (target) target[SIM_PROBE_MARKER as "__simProbe"] = aids.probe;
  return aids;
}
