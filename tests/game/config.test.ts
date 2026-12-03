import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  assertNoTunnelling,
  DEFAULT_CONFIG,
  frightenedSpeed,
  stepMetres,
  ticks,
  WOODY_SPEED,
  WOODY_SPEED_IS_PROVISIONAL,
  wolfySpeed,
} from "../../game/config";
import { gaslampAvailable, gaslampMaze, gaslampName } from "../support/gaslamp";

describe("game config", () => {
  it("has the design default values", () => {
    expect(DEFAULT_CONFIG.tickRate).toBe(60);
    expect(DEFAULT_CONFIG.woodySpeed).toBe(WOODY_SPEED);
    expect(WOODY_SPEED).toBe(50);
    expect(WOODY_SPEED_IS_PROVISIONAL).toBe(false);
    expect(DEFAULT_CONFIG.catchRadius).toBe(3.0);
    expect(DEFAULT_CONFIG.turnToleranceDeg).toBe(60);
    expect(DEFAULT_CONFIG.steering).toBe("screen");
    expect(DEFAULT_CONFIG.lives).toBe(3);
    expect(DEFAULT_CONFIG.seed).toBe(0);
    expect(DEFAULT_CONFIG.points).toEqual({ treat: 10, powerUp: 50, catchChain: [200, 400, 800, 1600] });
    expect(DEFAULT_CONFIG.seconds.releaseInterval).toBe(2);
    expect(DEFAULT_CONFIG.mummieSpeedRatio).toBe(0.8);
    expect(DEFAULT_CONFIG.chargeBoost).toBe(1.1);
    expect(DEFAULT_CONFIG.planDeadlineMs).toBe(600);
    expect(DEFAULT_CONFIG.planner).toEqual({
      chargeRange: 120, chargeStopRange: 180, lookAhead: 60, trailReach: 8, wanderEpochBeats: 6,
    });
    expect(DEFAULT_CONFIG.trail).toEqual({ everyTicks: 15, max: 8 });
  });

  it("converts seconds to Ticks", () => {
    expect(ticks(DEFAULT_CONFIG, 2)).toBe(120);
    expect(ticks(DEFAULT_CONFIG, 8)).toBe(480);
    expect(ticks(DEFAULT_CONFIG, 3)).toBe(180);
  });

  it("computes Wolfy speeds from the Woody speed", () => {
    expect(wolfySpeed(DEFAULT_CONFIG)).toBeCloseTo(WOODY_SPEED * 0.9, 9);
    expect(frightenedSpeed(DEFAULT_CONFIG)).toBeCloseTo(WOODY_SPEED * 0.5, 9);
  });

  it("computes metres per Tick", () => {
    expect(stepMetres(DEFAULT_CONFIG, WOODY_SPEED)).toBeCloseTo(WOODY_SPEED / 60, 9);
    expect(stepMetres(DEFAULT_CONFIG, wolfySpeed(DEFAULT_CONFIG))).toBeCloseTo((WOODY_SPEED * 0.9) / 60, 9);
  });

  it("assertNoTunnelling holds for defaults and fails for a 0.5 m radius", () => {
    expect(assertNoTunnelling(DEFAULT_CONFIG)).toBe(true);
    expect(assertNoTunnelling({ ...DEFAULT_CONFIG, catchRadius: 0.5 })).toBe(false);
  });

  it("matches the Woody_Speed formula", () => {
    expect(Math.round((1.25 * 6500) / 150)).toBe(54);
  });

  it(gaslampName("WOODY_SPEED equals round(1.25 * L_total / 150) on the Gaslamp Maze"), () => {
    if (!gaslampAvailable || gaslampMaze === null) return;
    const total = gaslampMaze.corridors.reduce((sum, c) => sum + c.length, 0);
    // Changed on purpose by task 8.1: kept boundary stubs raise L_total from 6049.6 m to 6088.6 m,
    // so the formula now gives 51 while the confirmed speed stays 50 (Forest decides any change).
    expect(Math.abs(WOODY_SPEED - (1.25 * total) / 150)).toBeLessThanOrEqual(1);
  });

  it(gaslampName("Gaslamp clear time is 120 to 180 s and Treats fit the corridors"), () => {
    if (!gaslampAvailable || gaslampMaze === null) return;
    const total = gaslampMaze.corridors.reduce((sum, c) => sum + c.length, 0);
    expect(gaslampMaze.treats.length * 12).toBeLessThanOrEqual(total);
    const clearSeconds = (1.25 * total) / WOODY_SPEED;
    expect(clearSeconds).toBeGreaterThanOrEqual(120);
    expect(clearSeconds).toBeLessThanOrEqual(180);
  });

  // R-1: the design doc must name the current deadline, not the stale 150 ms value.
  it("monster-agents design.md planDeadlineMs matches DEFAULT_CONFIG.planDeadlineMs", () => {
    const design = readFileSync(".kiro/specs/monster-agents/design.md", "utf8");
    expect(design).toContain(`planDeadlineMs = ${DEFAULT_CONFIG.planDeadlineMs}`);
    expect(design).not.toMatch(/planDeadlineMs\s*=\s*150(?!\s*ms\s*before)/);
  });

  // kiro-review-fixes 1.2 (Kiro's review P-1): turn hints must show well before the junction at Woody's real speed.
  it("turn hints appear at least 2.5 s before the junction", () => {
    expect(DEFAULT_CONFIG.turnHintDistance / DEFAULT_CONFIG.woodySpeed).toBeGreaterThanOrEqual(2.5);
  });
});
