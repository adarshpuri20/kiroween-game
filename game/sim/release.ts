// Release clock and mode changes of the monsters at the start of a playing Tick.
// Pure; never mutates its inputs.
import { ticks, type GameConfig } from "../config";
import type { MonsterState } from "./monster-state";

/** The Tick count on the Release_Clock at which monster `index` leaves the Den. */
export function releaseAt(config: GameConfig, index: number): number {
  return index * ticks(config, config.seconds.releaseInterval);
}

export type ModeUpdate = {
  monsters: readonly MonsterState[];
  /** True for a monster that was just released or whose mode just ended: it plans off-beat. */
  changed: readonly boolean[];
};

/**
 * Ends frightened mode when its timer is 0 and releases monsters in order. A monster is
 * released when Grace is over, the Release_Clock has reached `index * Release_Interval`
 * and its own Den_Wait is 0.
 */
export function updateModes(
  monsters: readonly MonsterState[],
  frightenedLeft: number,
  graceLeft: number,
  releaseClock: number,
  config: GameConfig,
): ModeUpdate {
  const changed: boolean[] = [];
  const next = monsters.map((m, i) => {
    let s = m;
    let did = false;
    if (frightenedLeft === 0 && s.mode === "frightened") {
      s = { ...s, mode: "normal" };
      did = true;
    }
    if (!s.released && graceLeft === 0 && s.denWait === 0 && releaseClock >= releaseAt(config, i)) {
      const frightened = frightenedLeft > 0 && (s.mode === "frightened" || s.frightenOnRelease);
      s = { ...s, released: true, mode: frightened ? "frightened" : "normal", frightenOnRelease: false };
      did = true;
    }
    changed.push(did);
    return s;
  });
  return { monsters: next, changed };
}
