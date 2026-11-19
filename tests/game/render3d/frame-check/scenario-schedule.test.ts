// characters-feel-world task 14.3 (design F6.4, Requirements 37.4, 37.10): the pure schedule of the in-play scenarios and the
// deterministic idle-Woody recording. No Chrome, no GL.
// **Validates: Requirements 37.4, 37.10**
import { describe, expect, it } from "vitest";
import {
  CORNERS, cornerSchedule, GAME_OVER_TAIL, HEARTBEAT_SWEEP, nearestNeighbours, nearestToCorner, replayStart, sampleSchedule,
} from "../../../../game/render3d/frame-check/scenario-schedule";
import { recordIdleRound } from "../../../../game/render3d/frame-check/idle-round";
import type { Screen } from "../../../../game/sim/state";
import { gaslampMaze } from "../../../support/gaslamp";
import { makeCtx } from "../../../support/sim-run";

const run = (screen: Screen, n: number): Screen[] => Array.from({ length: n }, () => screen);

describe("sampleSchedule", () => {
  it("samples playing every 12 ticks from the segment start", () => {
    const s = sampleSchedule([...run("countdown", 4), ...run("playing", 30)]);
    expect(s.filter((x) => x.screen === "playing").map((x) => x.index)).toEqual([4, 16, 28]);
  });

  it("samples deathBeat at beat ticks 0, 6, 12, 24, 36, 59 and gameOver at its first tick and 60 later", () => {
    const s = sampleSchedule([...run("playing", 3), ...run("deathBeat", 60), ...run("gameOver", GAME_OVER_TAIL)]);
    expect(s.filter((x) => x.screen === "deathBeat").map((x) => x.offset)).toEqual([0, 6, 12, 24, 36, 59]);
    expect(s.filter((x) => x.screen === "gameOver").map((x) => x.offset)).toEqual([0, 60]);
  });

  it("samples countdown at its first tick and half-way, and is a pure function of the screens", () => {
    const screens = [...run("countdown", 180), ...run("playing", 24)];
    expect(sampleSchedule(screens).filter((x) => x.screen === "countdown").map((x) => x.offset)).toEqual([0, 90]);
    expect(sampleSchedule(screens)).toEqual(sampleSchedule([...screens]));
  });

  it("starts the replay 6 ticks before the screen and at most 120 ticks before the sample", () => {
    expect(replayStart({ index: 50, segmentStart: 40 })).toBe(34);
    expect(replayStart({ index: 500, segmentStart: 40 })).toBe(380);
    expect(replayStart({ index: 3, segmentStart: 0 })).toBe(0);
  });
});

describe("corners helpers", () => {
  const pts = [{ id: 3, x: -0.9, y: 0.9 }, { id: 1, x: -0.9, y: 0.9 }, { id: 2, x: 0.9, y: -0.9 }, { id: 4, x: 0, y: 0 }];

  it("finds the junction nearest each corner, ties to the lower id", () => {
    expect(nearestToCorner(pts, "topLeft")).toBe(1);
    expect(nearestToCorner(pts, "bottomRight")).toBe(2);
    expect(nearestToCorner([], "topLeft")).toBeNull();
  });

  it("lists the nearest neighbours nearest first without the point itself", () => {
    // Points 1, 2 and 3 are all the same distance from point 4, so the tie goes to the lower ids.
    expect(nearestNeighbours(pts, 4, 2)).toEqual([1, 2]);
    expect(nearestNeighbours(pts, 1, 1)).toEqual([3]);
    expect(nearestNeighbours(pts, 99, 2)).toEqual([]);
  });

  it("sweeps four corners times twelve heartbeat ticks, in a fixed order", () => {
    const s = cornerSchedule();
    expect(s).toHaveLength(CORNERS.length * HEARTBEAT_SWEEP.length);
    expect(s[0]).toEqual({ corner: "topLeft", heartbeatTick: 0 });
    expect(HEARTBEAT_SWEEP.at(-1)).toBe(66);
    expect(s).toEqual(cornerSchedule());
  });
});

describe("idle Woody round (Gaslamp)", () => {
  const maze = gaslampMaze;
  it.skipIf(maze === null)("is deterministic and reaches a catch and game over", () => {
    const ctx = makeCtx(maze!);
    const a = recordIdleRound(ctx);
    const b = recordIdleRound(makeCtx(maze!));
    expect(a.length).toBe(b.length);
    expect(JSON.stringify(a.at(-1))).toBe(JSON.stringify(b.at(-1)));
    const screens = a.map((s) => s.screen);
    expect(screens).toContain("deathBeat");
    expect(screens.at(-1)).toBe("gameOver");
    const kinds = new Set(sampleSchedule(screens).map((x) => x.screen));
    expect(kinds).toContain("playing");
    expect(kinds).toContain("gameOver");
  });
});
