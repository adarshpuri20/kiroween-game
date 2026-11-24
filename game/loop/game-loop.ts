// Edge: the requestAnimationFrame loop. Every browser global is injected, so it runs under Node.
// Converts frame time to Ticks, runs the Simulation, applies Effects and draws once per frame.
import type { Effect, SimContext, GameState } from "../sim/state";
import type { InputEvent } from "../sim/events";
import { applyEvents } from "../sim/apply-events";
import type { BeatPlans } from "../sim/apply-plans";
import { step } from "../sim/step";
import type { HighScoreStore } from "../storage/high-score-store";
import { advance } from "./accumulator";

export type FrameStats = {
  averageMs: number;
  worstMs: number;
  /** 95th percentile (nearest rank) of the window. Refreshed every `P95_EVERY` frames. */
  p95Ms: number;
  frames: number;
  /** Set by the app when the active renderer exposes scene statistics. */
  renderer?: { drawCalls: number; triangles: number; tier?: string };
};

const P95_EVERY = 30;

/** Nearest-rank 95th percentile of a non-empty list. Sorts a copy. */
export function percentile95(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.max(0, Math.ceil(0.95 * sorted.length) - 1)] ?? 0;
}

export type Scheduler = {
  request(callback: (timestampMs: number) => void): number;
  cancel(handle: number): void;
};

export type GameLoopOptions = {
  ctx: SimContext;
  initial: GameState;
  scheduler: Scheduler;
  store: Pick<HighScoreStore, "write">;
  /** Returns queued input events in arrival order and empties the queue. */
  drain: () => readonly InputEvent[];
  /** Draws one frame. The caller binds the canvas context and the Renderer. */
  draw: (prev: GameState, state: GameState, alpha: number) => void;
  /** Supplies the Beat's plans for `step` (plan-ahead Coordinator). Absent: the Simulation plans locally. */
  beatPlans?: (state: GameState) => BeatPlans | undefined;
  /** Called after every simulated Tick with the state before and after it and its Effects. Read-only (sound adapter). */
  onTick?: (prev: GameState, next: GameState, effects: readonly Effect[]) => void;
  /** Optional filter applied to each Tick's resulting state (dev-only play-test aids). Absent in production. */
  afterTick?: (state: GameState) => GameState;
  /** Frame-time meter, off by default. Called once per frame when enabled. */
  onFrameStats?: (stats: FrameStats) => void;
  /** Longest frame time that is counted, in ms. */
  maxFrameMs?: number;
};

export type GameLoop = {
  start(): void;
  stop(): void;
  /** Replaces the state (new round or stage). `prev` follows, so nothing is interpolated. */
  setState(state: GameState): void;
  getState(): GameState;
};

export const METER_WINDOW = 120;

/** True when the query string holds `fps=1`. Takes `location.search` as text. */
export function isFpsMeterEnabled(search: string): boolean {
  const query = search.startsWith("?") ? search.slice(1) : search;
  return query.split("&").some((pair) => pair === "fps=1");
}

export type FrameMeter = {
  /** Records a requestAnimationFrame timestamp. Returns stats once two timestamps are known. */
  record(timestampMs: number): FrameStats | null;
};

/** Average and worst frame time of the last `window` frames. */
export function createFrameMeter(window = METER_WINDOW): FrameMeter {
  const times: number[] = [];
  let last: number | null = null;
  let recorded = 0;
  let p95 = 0;
  return {
    record(timestampMs) {
      if (last === null) {
        last = timestampMs;
        return null;
      }
      times.push(Math.max(0, timestampMs - last));
      last = timestampMs;
      if (times.length > window) times.shift();
      let sum = 0;
      let worst = 0;
      for (const t of times) {
        sum += t;
        if (t > worst) worst = t;
      }
      if (recorded % P95_EVERY === 0) p95 = percentile95(times);
      recorded++;
      return { averageMs: sum / times.length, worstMs: worst, p95Ms: p95, frames: times.length };
    },
  };
}

export function createGameLoop(options: GameLoopOptions): GameLoop {
  const { ctx, scheduler, store, drain, draw, onFrameStats } = options;
  const dtMs = 1000 / ctx.config.tickRate;
  const meter = onFrameStats ? createFrameMeter() : null;

  let state = options.initial;
  let prev = state;
  let acc = 0;
  let lastTs: number | null = null;
  let handle: number | null = null;
  let pending: InputEvent[] = [];

  function applyEffects(effects: readonly Effect[]): void {
    for (const effect of effects) {
      if (effect.kind === "highScore") store.write(effect.neighbourhoodId, effect.value);
    }
  }

  function frame(timestampMs: number): void {
    handle = scheduler.request(frame);
    const frameMs = lastTs === null ? 0 : timestampMs - lastTs;
    lastTs = timestampMs;

    if (meter && onFrameStats) {
      const stats = meter.record(timestampMs);
      if (stats) onFrameStats(stats);
    }

    pending.push(...drain());

    if (state.screen === "paused") {
      // No Tick runs and no time builds up, so resuming never bursts.
      acc = 0;
      if (pending.length > 0) {
        state = applyEvents(state, ctx, pending);
        pending = [];
      }
      prev = state;
    } else {
      const result = advance(acc, frameMs, dtMs, options.maxFrameMs);
      acc = result.acc;
      // With no Tick this frame, events wait for the next one instead of being lost.
      for (let i = 0; i < result.ticks; i++) {
        prev = state;
        const out = step(state, ctx, i === 0 ? pending : [], options.beatPlans?.(state));
        state = options.afterTick ? options.afterTick(out.state) : out.state;
        applyEffects(out.effects);
        options.onTick?.(prev, state, out.effects);
        if (i === 0) pending = [];
      }
    }

    draw(prev, state, acc / dtMs);
  }

  return {
    start() {
      if (handle !== null) return;
      lastTs = null;
      acc = 0;
      handle = scheduler.request(frame);
    },
    stop() {
      if (handle === null) return;
      scheduler.cancel(handle);
      handle = null;
    },
    setState(next) {
      state = next;
      prev = next;
      acc = 0;
      pending = [];
    },
    getState() {
      return state;
    },
  };
}
