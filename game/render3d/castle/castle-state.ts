// Castle state machine (characters-feel-world task 2.4, Requirements 18.4, 18.5, 21.3). Pure: no scene, no GL, no
// Math.random. `scene.ts` steps the status once per frame and writes the result into the castle material.
import type { MonsterState } from "../../sim/monster-state";
import type { Screen } from "../../sim/state";

export type CastleAnimState = "hidden" | "idle" | "active";

/** Opacity of the faded castle at idle (Requirement 18.4). 0.4 (Forest, 2026-11-24); was 0.25. */
export const IDLE_OPACITY = 0.4;
/** Ticks the glow takes to rise from 0 to 1 after a leap starts (and to fall back after the hold). */
export const GLOW_RAMP_TICKS = 20;
/** Ticks the castle stays active after the last leap ended before it returns to idle. */
export const ACTIVE_HOLD_TICKS = 120;

/**
 * The machine's memory. `sinceTick` is the tick of the last state change; `lastLeapTick` is the last tick on which a
 * leap was active, or -1 when none has happened since the castle was last hidden.
 */
export type CastleStatus = { state: CastleAnimState; sinceTick: number; lastLeapTick: number };

export const INITIAL_CASTLE_STATUS: CastleStatus = { state: "hidden", sinceTick: 0, lastLeapTick: -1 };

export type CastleUniforms = { opacity: number; glowIntensity: number; visible: boolean };

/** True before a round exists (no monsters) and during the countdown ("before round start"). */
function isHiddenScreen(monsters: readonly MonsterState[], screen: Screen): boolean {
  return monsters.length === 0 || screen === "countdown";
}

/**
 * One frame of the machine. `tick` is the sim tick; a tick that runs backwards (new round) restarts the hold timer.
 *
 * - hidden: no monsters or the countdown screen.
 * - hidden -> idle when the round is live; idle -> active when `anyLeapActive`.
 * - active -> idle `ACTIVE_HOLD_TICKS` after `anyLeapActive` was last true.
 */
export function stepCastleState(
  prev: CastleStatus, monsters: readonly MonsterState[], screen: Screen, anyLeapActive: boolean, tick: number,
): CastleStatus {
  if (isHiddenScreen(monsters, screen)) {
    return prev.state === "hidden" ? prev : { state: "hidden", sinceTick: tick, lastLeapTick: -1 };
  }
  const lastLeap = anyLeapActive ? tick : Math.min(prev.lastLeapTick, tick);
  const from = prev.state === "hidden" ? "idle" : prev.state;
  if (from === "idle") {
    if (anyLeapActive) return { state: "active", sinceTick: tick, lastLeapTick: tick };
    return prev.state === "idle" ? { ...prev, lastLeapTick: lastLeap } : { state: "idle", sinceTick: tick, lastLeapTick: -1 };
  }
  // active
  if (!anyLeapActive && tick - lastLeap >= ACTIVE_HOLD_TICKS) return { state: "idle", sinceTick: tick, lastLeapTick: lastLeap };
  return { ...prev, lastLeapTick: lastLeap };
}

const clamp01 = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x);

/**
 * Material values for a status at `tick`.
 * - hidden: invisible.
 * - idle: opacity 0.4 (IDLE_OPACITY), glow 0. Coming from active it eases down over `GLOW_RAMP_TICKS` instead of jumping.
 * - active: opacity 1, glow rising to 1 over `GLOW_RAMP_TICKS`.
 */
export function castleUniforms(status: CastleStatus, tick: number): CastleUniforms {
  const f = clamp01((tick - status.sinceTick) / GLOW_RAMP_TICKS);
  switch (status.state) {
    case "hidden":
      return { opacity: 0, glowIntensity: 0, visible: false };
    case "active":
      return { opacity: 1, glowIntensity: f, visible: true };
    case "idle": {
      const cameFromActive = status.lastLeapTick >= 0;
      const k = cameFromActive ? 1 - f : 0;
      return { opacity: IDLE_OPACITY + (1 - IDLE_OPACITY) * k, glowIntensity: k, visible: true };
    }
  }
}
