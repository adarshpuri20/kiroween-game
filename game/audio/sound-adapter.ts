// Edge adapter (S.3): turns sim transitions into sound events. Reads the state before and after one tick plus the tick's
// Effects; writes nothing back, so sound never changes gameplay. The proximity tension comes from the same read-only
// path distance as the heartbeat glow (sim/proximity-distance.ts, task 4.2).
import type { MazeIndex } from "../../planner/maze-index";
import { nearestActiveDistM, proximityTension } from "../sim/proximity-distance";
import type { Effect, GameState } from "../sim/state";
import { announcerLineFor } from "./announcer";
import type { SoundEvent, SoundOutput } from "./audio-engine";

/** Below this tension no sting plays. */
export const STING_MIN_TENSION = 0.05;
/** Ticks between stings: 72 (1.2 s at 60 ticks per second) at the threshold, 36 at full tension. */
export const STING_SLOW_TICKS = 72;
export const STING_FAST_TICKS = 36;
/** While the tension is below the threshold the distance is re-checked this often (ticks). */
export const STING_RECHECK_TICKS = 12;

const takenCount = (s: GameState): number => s.powerUpsTaken.reduce((n, t) => n + (t ? 1 : 0), 0);

/** The sound events for one tick, in play order. Pure. */
export function soundEventsFor(prev: GameState, next: GameState, effects: readonly Effect[]): SoundEvent[] {
  const out: SoundEvent[] = [];
  if (next.treatsLeft < prev.treatsLeft) out.push("treatPickup");
  if (takenCount(next) > takenCount(prev)) out.push("powerPickup");
  if (next.timers.frightened > prev.timers.frightened) out.push("frightened");
  for (const e of effects) if (e.kind === "catch") out.push("eatMonster");
  if (next.screen !== prev.screen) {
    if (next.screen === "deathBeat") out.push("catch");
    else if (next.screen === "stageCleared") out.push("stageClear");
    else if (next.screen === "gameOver") out.push("gameOver");
  }
  return out;
}

/** Ticks until the next sting at this tension: shorter as the monster gets closer. */
export function stingInterval(tension: number): number {
  const t = Math.min(1, Math.max(0, tension));
  return Math.round(STING_SLOW_TICKS - (STING_SLOW_TICKS - STING_FAST_TICKS) * t);
}

export type SoundAdapter = {
  onTick(prev: GameState, next: GameState, effects: readonly Effect[], index: MazeIndex): void;
  /** Forget the sting timer (new round or stage). */
  reset(): void;
};

export type SoundAdapterDeps = {
  output: SoundOutput;
  /** Tension in [0, 1] for a state. Defaults to the path-distance tension of the heartbeat glow. */
  tension?: (index: MazeIndex, state: GameState) => number;
  /** Receives the announcer line for a tick (S.4). Absent: no announcer. Read-only on the sim. */
  announce?: (line: string) => void;
};

function defaultTension(index: MazeIndex, state: GameState): number {
  const d = nearestActiveDistM(index, state);
  return d === null ? 0 : proximityTension(d);
}

export function createSoundAdapter(deps: SoundAdapterDeps): SoundAdapter {
  const { output } = deps;
  const tensionOf = deps.tension ?? defaultTension;
  let nextStingAt = 0;
  let lastTick = -1;

  return {
    reset() {
      nextStingAt = 0;
      lastTick = -1;
    },
    onTick(prev, next, effects, index) {
      if (next.tick < lastTick) nextStingAt = 0; // a new round restarted the tick count
      lastTick = next.tick;
      for (const event of soundEventsFor(prev, next, effects)) output.play(event);
      const line = deps.announce ? announcerLineFor(prev, next, effects) : null;
      if (line !== null) deps.announce?.(line);
      if (next.screen !== "playing" || output.isMuted() || next.tick < nextStingAt) return;
      const tension = tensionOf(index, next);
      if (tension >= STING_MIN_TENSION) {
        output.play("monsterNear", tension); // the voice fades with the tension
        nextStingAt = next.tick + stingInterval(tension);
      } else {
        nextStingAt = next.tick + STING_RECHECK_TICKS;
      }
    },
  };
}
