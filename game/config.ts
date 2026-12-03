// Game configuration: every tunable value of the simulation lives here.
// No console, no clock, no randomness.
import type { PlannerParams } from "../planner/monster-types";

/**
 * Woody's speed in metres per second.
 *
 * Formula: round(k * L_total / T) with k = 1.25, T = 150 s.
 *
 * Current Gaslamp preset (seed 0, generator 1.2.0): L_total = 5920.5 m, N_treats = 464.
 * The formula now gives round(1.25 * 5920.5 / 150) = round(49.3) = 49 m/s, but the constant stays 50
 * (set when L_total was 6049.6 m and N_treats 475; 1.1.0 had 6088.6 m and 471). Pending Forest's decision; not changed.
 * See docs/game-loop-speed-confirmation.md.
 */
export const WOODY_SPEED = 50;
export const WOODY_SPEED_IS_PROVISIONAL = false;

export type GameConfig = {
  tickRate: number; // Ticks per second (60)
  woodySpeed: number; // metres per second
  wolfySpeedRatio: number; // Wolfy normal speed as a fraction of woodySpeed
  frightenedSpeedRatio: number; // Wolfy Frightened speed as a fraction of woodySpeed
  catchRadius: number; // metres
  turnToleranceDeg: number; // degrees
  /**
   * Screen compass (game/sim/compass.ts): how much shorter a north-south street looks than an east-west one on
   * screen, cos of the camera tilt (TILT_DEG 35 in game/render3d/camera.ts; a test keeps the two equal). Arrows are
   * matched to streets as they look on screen. Null: the older angle rule (turnToleranceDeg) with no compass.
   */
  compassNorthScale: number | null;
  /** Steering: "screen" arrows match the screen; "woody" turns are relative to Woody's own heading. */
  steering: "screen" | "woody";
  /** Grid_Yaw (play-feel 3): camera yaw in degrees that lines the stage's main streets up with the screen; set per round. */
  gridYawDeg: number;
  /** Turn_Hints (play-feel 4) show when Woody is this many metres of path from the next junction. */
  turnHintDistance: number;
  lives: number;
  seconds: {
    countdownStep: number;
    countdownSteps: number;
    grace: number;
    frightened: number;
    denWait: number;
    stageClear: number;
    /** The catch beat after Woody is caught. Must not exceed countdownStep * countdownSteps. */
    deathBeat: number;
    releaseInterval: number; // seconds between monster releases from the Den
  };
  mummieSpeedRatio: number; // Mummie's normal speed as a fraction of the other monsters' normal speed
  chargeBoost: number; // Franky's charging speed as a multiple of his normal speed
  points: { treat: number; powerUp: number; catchChain: readonly number[] };
  planDeadlineMs: number; // how long the client waits for a Server_Plan
  planner: PlannerParams;
  trail: { everyTicks: number; max: number }; // Woody_Trail sampling
  seed: number;
};

export const DEFAULT_CONFIG: GameConfig = {
  tickRate: 60,
  woodySpeed: WOODY_SPEED,
  wolfySpeedRatio: 0.9,
  frightenedSpeedRatio: 0.5,
  catchRadius: 3.0,
  turnToleranceDeg: 60,
  compassNorthScale: 0.8191520442889918, // Math.cos(35 degrees)
  steering: "screen",
  gridYawDeg: 0,
  turnHintDistance: 150, // 3 s at woodySpeed 50 (kiro-review-fixes 1.1; was 30 m = 0.6 s)
  lives: 3,
  seconds: {
    countdownStep: 1,
    countdownSteps: 3,
    grace: 2,
    frightened: 8,
    denWait: 3,
    stageClear: 3,
    deathBeat: 1.0,
    releaseInterval: 2,
  },
  mummieSpeedRatio: 0.8,
  chargeBoost: 1.1,
  points: { treat: 10, powerUp: 50, catchChain: [200, 400, 800, 1600] },
  planDeadlineMs: 600,
  planner: { chargeRange: 120, chargeStopRange: 180, lookAhead: 60, trailReach: 8, wanderEpochBeats: 6 },
  trail: { everyTicks: 15, max: 8 },
  seed: 0,
};

/** Converts seconds to whole Ticks: Math.round(seconds * tickRate). */
export function ticks(config: GameConfig, seconds: number): number {
  return Math.round(seconds * config.tickRate);
}

/** Metres moved in one Tick at the given speed (metres per second). */
export function stepMetres(config: GameConfig, speed: number): number {
  return speed / config.tickRate;
}

/** Wolfy's normal speed in metres per second. */
export function wolfySpeed(config: GameConfig): number {
  return config.woodySpeed * config.wolfySpeedRatio;
}

/** Wolfy's Frightened speed in metres per second. */
export function frightenedSpeed(config: GameConfig): number {
  return config.woodySpeed * config.frightenedSpeedRatio;
}

/**
 * True when the catch radius is at least half the largest closing distance
 * per Tick, so two movers heading towards each other cannot step over each other.
 */
export function assertNoTunnelling(config: GameConfig): boolean {
  const fastest = Math.max(wolfySpeed(config) * Math.max(1, config.chargeBoost), frightenedSpeed(config));
  const closingPerTick = stepMetres(config, config.woodySpeed + fastest);
  return config.catchRadius >= closingPerTick / 2;
}
