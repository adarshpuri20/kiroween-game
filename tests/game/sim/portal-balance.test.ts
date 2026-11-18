// Task 8.19: scripted Gaslamp balance run with and without wrap links (measurement, no tuning). Validates: Requirements 27, 29
// The numbers pinned here are the ones reported in docs/portals-notes.md. A change in any of them means a rule or a
// constant moved, so update the notes with the new run.
import { describe, expect, it } from "vitest";
import { buildMazeIndex } from "../../../planner/maze-index";
import { denToPortalM, runBalance } from "../../support/portal-balance-run";
import { gaslamp } from "../../support/portal-walk-support";

const W = 10040852408;
const E = 10717988842;
const maze = gaslamp.value;
// Start, west end, wrap, east streets, back to the east end, wrap, west streets, start (the route repeats).
const waypoints = [maze.puppyStart, W, E, 49282609, E, W, 49112939, maze.puppyStart];
const TOTAL_TICKS = 7200; // 120 s at 60 ticks per second; the run ends earlier when the third life is lost

describe("Gaslamp balance run", () => {
  const withP = runBalance(maze, { withPortals: true, waypoints, totalTicks: TOTAL_TICKS });
  const free = runBalance(maze, { withPortals: false, waypoints, totalTicks: TOTAL_TICKS });

  it("with portals: Woody wraps at least twice and follows the route", () => {
    expect(withP.wraps).toBeGreaterThanOrEqual(2);
    expect(withP.routeMisses).toBe(0);
    expect(withP).toMatchObject({
      ticksRun: 4019, playingTicks: 3419, measuredTicks: 2576, catches: 3, ticksToFirstCatch: 1369,
      frightenedCatches: 0, wraps: 4, finalScreen: "gameOver", treatsLeft: 404,
    });
    expect(withP.meanPathM).toBeCloseTo(204.014, 2);
    expect(withP.p10PathM).toBeCloseTo(36.954, 3);
    expect(withP.minPathM).toBeCloseTo(3.289, 3);
  });

  it("without portals: no wrap, same route by street", () => {
    expect(free.wraps).toBe(0);
    expect(free.routeMisses).toBe(0);
    expect(free).toMatchObject({
      ticksRun: 5710, playingTicks: 5110, measuredTicks: 4267, catches: 3, ticksToFirstCatch: 2096,
      frightenedCatches: 0, finalScreen: "gameOver", treatsLeft: 370,
    });
    expect(free.meanPathM).toBeCloseTo(246.85, 2);
    expect(free.p10PathM).toBeCloseTo(97.643, 3);
    expect(free.minPathM).toBeCloseTo(3.077, 3);
  });

  it("is deterministic: the same run twice gives the same numbers", () => {
    expect(runBalance(maze, { withPortals: true, waypoints, totalTicks: TOTAL_TICKS })).toEqual(withP);
  });

  it("the Den is 497.56 m from the nearest portal junction (west end); the east end is 1051.45 m by street", () => {
    const plain = buildMazeIndex(maze, { portals: false });
    const linked = buildMazeIndex(maze);
    expect(denToPortalM(plain, maze.den, [W, E])).toBeCloseTo(497.56, 2);
    expect(denToPortalM(plain, maze.den, [W])).toBeCloseTo(497.56, 2);
    expect(denToPortalM(plain, maze.den, [E])).toBeCloseTo(1051.45, 2);
    expect(denToPortalM(linked, maze.den, [W, E])).toBeCloseTo(497.56, 2);
  });
});
