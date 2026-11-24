// Task 8.19: scripted Gaslamp balance run with and without wrap links (measurement, no tuning). Validates: Requirements 27, 29
// The numbers pinned here are the ones reported in docs/portals-notes.md. A change in any of them means a rule or a
// constant moved, so update the notes with the new run.
import { describe, expect, it } from "vitest";
import { buildMazeIndex } from "../../../planner/maze-index";
import { denToPortalM, runBalance } from "../../support/portal-balance-run";
import { gaslamp } from "../../support/portal-walk-support";

// Old east end: 10717988842 (gone in generator 1.2.0). The route now wraps over the east-west link 5757928693 to 10040852408.
const W = 10040852408;
const E = 5757928693;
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
    // Old (1.1.0): ticksRun 4019, playingTicks 3419, measuredTicks 2576, ticksToFirstCatch 1369, wraps 4, treatsLeft 404,
    // mean 204.014, p10 36.954, min 3.289. New (1.2.0 maze, remeasured):
    expect(withP).toMatchObject({
      ticksRun: 5402, playingTicks: 4802, measuredTicks: 3830, catches: 3, ticksToFirstCatch: 2674,
      frightenedCatches: 0, wraps: 5, finalScreen: "gameOver", treatsLeft: 380,
    });
    expect(withP.meanPathM).toBeCloseTo(243.583, 2);
    expect(withP.p10PathM).toBeCloseTo(63.492, 3);
    expect(withP.minPathM).toBeCloseTo(3.403, 3);
  });

  it("without portals: no wrap, same route by street", () => {
    expect(free.wraps).toBe(0);
    expect(free.routeMisses).toBe(0);
    // Old (1.1.0): ticksRun 5710, playingTicks 5110, measuredTicks 4267, ticksToFirstCatch 2096, treatsLeft 370,
    // mean 246.85, p10 97.643, min 3.077. New (remeasured):
    expect(free).toMatchObject({
      ticksRun: 5939, playingTicks: 5339, measuredTicks: 4016, catches: 3, ticksToFirstCatch: 2275,
      frightenedCatches: 0, finalScreen: "gameOver", treatsLeft: 375,
    });
    expect(free.meanPathM).toBeCloseTo(249.685, 2);
    expect(free.p10PathM).toBeCloseTo(92.23, 3);
    expect(free.minPathM).toBeCloseTo(3.211, 3);
  });

  it("is deterministic: the same run twice gives the same numbers", () => {
    expect(runBalance(maze, { withPortals: true, waypoints, totalTicks: TOTAL_TICKS })).toEqual(withP);
  });

  it("the Den is 497.56 m from the nearest portal junction (west end); the east end is 1077.48 m by street (was 1051.45 m)", () => {
    const plain = buildMazeIndex(maze, { portals: false });
    const linked = buildMazeIndex(maze);
    expect(denToPortalM(plain, maze.den, [W, E])).toBeCloseTo(497.56, 2);
    expect(denToPortalM(plain, maze.den, [W])).toBeCloseTo(497.56, 2);
    expect(denToPortalM(plain, maze.den, [E])).toBeCloseTo(1077.48, 2);
    expect(denToPortalM(linked, maze.den, [W, E])).toBeCloseTo(497.56, 2);
  });
});
