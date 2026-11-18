// characters-feel-world task 3.1 (Requirements 6.1, 6.2, 6.4): smooth facing and the yaw part of stepMotion.
// **Validates: Requirements 6.1, 6.2, 6.4**
import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG } from "../../../game/config";
import { applyView, buildScene, updateScene } from "../../../game/render3d/scene";
import {
  createMotion, MAX_LAG_M, normaliseAngle, POS_TAU_S, smoothFacing, smoothPosition, stepMotion, SNAP_DT_S, SNAP_JUMP_M,
} from "../../../game/render3d/smooth-motion";
import type { InputEvent } from "../../../game/sim/events";
import { step } from "../../../game/sim/step";
import { createRound, type GameState } from "../../../game/sim/state";
import type { Maze } from "../../../maze/types";
import { buildMazeIndex, positionToXY } from "../../../planner/maze-index";
import { buildSyntheticMaze } from "../../support/synthetic-maze";

const DEG = Math.PI / 180;
const DT = 1 / 60;
const angDist = (a: number, b: number): number => {
  const d = Math.abs(normaliseAngle(a) - normaliseAngle(b));
  return Math.min(d, 2 * Math.PI - d);
};

describe("smoothFacing", () => {
  it("a 90 degree turn at 60 fps gets within 5 degrees in 150 ms or less, never stepping over 15 degrees a frame", () => {
    let yaw = 0;
    let reached = -1;
    for (let f = 1; f <= 30; f++) {
      const next = smoothFacing(yaw, Math.PI / 2, DT, false);
      expect(angDist(next, yaw)).toBeLessThanOrEqual(15 * DEG);
      yaw = next;
      if (reached < 0 && angDist(yaw, Math.PI / 2) <= 5 * DEG) reached = f * DT;
    }
    expect(reached).toBeGreaterThan(0);
    expect(reached).toBeLessThanOrEqual(0.15);
  });

  it("every per-frame step is at most 15 degrees on a 180 degree turn", () => {
    let yaw = 0;
    for (let f = 0; f < 40; f++) {
      const next = smoothFacing(yaw, Math.PI, DT, false);
      expect(angDist(next, yaw)).toBeLessThanOrEqual(15 * DEG);
      yaw = next;
    }
    expect(angDist(yaw, Math.PI)).toBeLessThan(1 * DEG);
  });

  it("dt = 0, negative or non-finite returns prev", () => {
    expect(smoothFacing(1.25, 3, 0, false)).toBe(1.25);
    expect(smoothFacing(1.25, 3, -0.01, false)).toBe(1.25);
    expect(smoothFacing(1.25, 3, Number.NaN, false)).toBe(1.25);
  });

  it("Reduce_Motion returns the target, normalised", () => {
    expect(smoothFacing(0.3, 2, DT, true)).toBeCloseTo(2, 12);
    expect(smoothFacing(0.3, -Math.PI / 2, DT, true)).toBeCloseTo(1.5 * Math.PI, 12);
  });

  it("the 180 degree tie-break is counter-clockwise and deterministic", () => {
    const a = smoothFacing(0, Math.PI, DT, false);
    expect(a).toBeGreaterThan(0);
    expect(a).toBeLessThan(Math.PI);
    expect(smoothFacing(0, Math.PI, DT, false)).toBe(a);
    const b = smoothFacing(Math.PI / 2, 1.5 * Math.PI, DT, false);
    expect(b).toBeGreaterThan(Math.PI / 2);
  });

  it("wraps through 2pi by the short way", () => {
    const next = smoothFacing(350 * DEG, 10 * DEG, DT, false);
    expect(next < 10 * DEG || next > 350 * DEG).toBe(true);
  });
});

describe("stepMotion yaw", () => {
  const P = { x: 0, y: 0 };
  const first = stepMotion(createMotion(), P, 1, 1, 0, false);

  it("snaps on the first frame", () => {
    expect(first.yaw).toBeCloseTo(1, 12);
    expect(first.ready).toBe(true);
  });

  it("eases on a normal frame", () => {
    const m = stepMotion(first, P, 1 + Math.PI / 2, 1 + DT, 0, false);
    expect(m.yaw).toBeGreaterThan(1);
    expect(m.yaw).toBeLessThan(1 + Math.PI / 2);
  });

  it("returns the same state for a zero gap", () => {
    expect(stepMotion(first, P, 3, 1, 0, false)).toBe(first);
  });

  it("snaps on a new resetEpoch, a long gap, a sim jump, and under Reduce_Motion", () => {
    const target = 3;
    expect(stepMotion(first, P, target, 1 + DT, 1, false).yaw).toBeCloseTo(target, 12);
    expect(stepMotion(first, P, target, 1 + SNAP_DT_S + 0.01, 0, false).yaw).toBeCloseTo(target, 12);
    expect(stepMotion(first, { x: SNAP_JUMP_M + 1, y: 0 }, target, 1 + DT, 0, false).yaw).toBeCloseTo(target, 12);
    expect(stepMotion(first, P, target, 1 + DT, 0, true).yaw).toBeCloseTo(target, 12);
    expect(stepMotion(first, P, target, 1, 0, true).yaw).toBeCloseTo(target, 12);
  });
});

describe("live path: updateScene writes the smoothed yaw", () => {
  it("two frames across a turn: the second yaw lies between the old and the new heading", () => {
    const maze = buildSyntheticMaze({ cols: 4, rows: 4, spacing: 60, seed: 0 });
    const base = createRound({ maze, index: buildMazeIndex(maze), config: DEFAULT_CONFIG }, 0);
    const h = buildScene(maze);
    const east = { ...base, tick: 10, woody: { ...base.woody, heading: { x: 1, y: 0 } } };
    const north = { ...base, tick: 11, woody: { ...base.woody, heading: { x: 0, y: 1 } } };
    updateScene(h, east, east, 0, false, 10);
    const oldYaw = h.woody.root.rotation.y;
    expect(oldYaw).toBeCloseTo(0, 9);
    updateScene(h, east, north, 0, false, 11);
    const newYaw = h.facing.woody;
    expect(newYaw).toBeCloseTo(Math.PI / 2, 9);
    const second = h.woody.root.rotation.y;
    expect(second).toBeGreaterThan(0);
    expect(second).toBeLessThan(newYaw);
    expect(second).not.toBeCloseTo(newYaw, 6);
  });
});

describe("smoothPosition", () => {
  const Q = { x: 0, y: 0 };

  it("moves a first-order step: fraction 1 - exp(-dt / POS_TAU_S) of the gap", () => {
    const r = smoothPosition(Q, { x: 1, y: 0 }, DT, false);
    expect(r.x).toBeCloseTo(1 - Math.exp(-DT / POS_TAU_S), 12);
    expect(r.y).toBe(0);
  });

  it("keeps the offset from p within MAX_LAG_M", () => {
    const r = smoothPosition(Q, { x: 30, y: 40 }, DT, false);
    expect(Math.hypot(30 - r.x, 40 - r.y)).toBeCloseTo(MAX_LAG_M, 9);
    expect(r.x / r.y).toBeCloseTo(30 / 40, 9);
  });

  it("Reduce_Motion returns p; a negative or non-finite dt returns q", () => {
    expect(smoothPosition(Q, { x: 5, y: 6 }, DT, true)).toEqual({ x: 5, y: 6 });
    expect(smoothPosition({ x: 1, y: 2 }, { x: 5, y: 6 }, -0.1, false)).toEqual({ x: 1, y: 2 });
    expect(smoothPosition({ x: 1, y: 2 }, { x: 5, y: 6 }, Number.NaN, false)).toEqual({ x: 1, y: 2 });
  });

  it("stepMotion snaps x and z on the first frame, a new epoch, a long gap, a jump and Reduce_Motion", () => {
    const start = stepMotion(createMotion(), { x: 3, y: 4 }, 0, 1, 0, false);
    expect([start.x, start.z]).toEqual([3, 4]);
    const P = { x: 4, y: 4 };
    const eased = stepMotion(start, P, 0, 1 + DT, 0, false);
    expect(eased.x).toBeGreaterThan(3);
    expect(eased.x).toBeLessThan(4);
    expect(stepMotion(start, P, 0, 1 + DT, 1, false).x).toBe(4);
    expect(stepMotion(start, P, 0, 1 + SNAP_DT_S + 0.01, 0, false).x).toBe(4);
    expect(stepMotion(start, { x: 3 + SNAP_JUMP_M + 1, y: 4 }, 0, 1 + DT, 0, false).x).toBe(3 + SNAP_JUMP_M + 1);
    expect(stepMotion(start, P, 0, 1 + DT, 0, true).x).toBe(4);
  });
});

// An L-shaped maze: east along 1-2 to the corner (100, 0), then north along 2-3.
function cornerMaze(): Maze {
  const base = buildSyntheticMaze({ cols: 3, rows: 3, spacing: 60, seed: 0 });
  return {
    ...base,
    junctions: [{ id: 1, x: 0, y: 0 }, { id: 2, x: 100, y: 0 }, { id: 3, x: 100, y: 100 }],
    corridors: [
      { id: "1-2", from: 1, to: 2, length: 100, polyline: [[0, 0], [100, 0]] },
      { id: "2-3", from: 2, to: 3, length: 100, polyline: [[100, 0], [100, 100]] },
    ],
    treats: [], powerUps: [], puppyStart: 1, den: 3,
  };
}

describe("live path: arc cornering", () => {
  const maze = cornerMaze();
  const base = createRound({ maze, index: buildMazeIndex(maze), config: DEFAULT_CONFIG }, 0);
  const perTick = DEFAULT_CONFIG.woodySpeed / DEFAULT_CONFIG.tickRate;
  const CORNER_TICK = 30;
  const stateAt = (i: number): GameState => {
    const d = 100 + (i - CORNER_TICK) * perTick; // metres along the whole route; 100 is the corner
    const east = d < 100;
    return {
      ...base, tick: i,
      woody: {
        ...base.woody,
        pos: { kind: "corridor", corridorId: east ? "1-2" : "2-3", distance: east ? d : d - 100 },
        heading: east ? { x: 1, y: 0 } : { x: 0, y: 1 },
      },
    };
  };
  const polylineDistance = (x: number, y: number): number =>
    Math.min(Math.abs(y) + Math.max(0, x - 100), Math.abs(x - 100) + Math.max(0, -y)); // distance to the L, both legs

  function run(): { lag: number[]; offPath: number[]; render: { x: number; y: number }[] } {
    const h = buildScene(maze);
    const lag: number[] = [];
    const offPath: number[] = [];
    const render: { x: number; y: number }[] = [];
    for (let i = 0; i <= CORNER_TICK + 40; i++) {
      const s = stateAt(i);
      updateScene(h, s, s, 0, false, i);
      const p = h.woody.root.position;
      const sim = positionToXY(h.index, s.woody.pos);
      render.push({ x: p.x, y: -p.z });
      lag.push(Math.hypot(sim.x - p.x, sim.y + p.z));
      offPath.push(i > 0 ? polylineDistance(p.x, -p.z) : 0);
    }
    return { lag, offPath, render };
  }

  it("the frame after the corner is off the sim polyline and within MAX_LAG_M of the sim position", () => {
    const { lag, offPath } = run();
    const after = CORNER_TICK + 1;
    expect(offPath[after]).toBeGreaterThan(0.05);
    expect(lag[after]).toBeLessThanOrEqual(MAX_LAG_M + 1e-9);
    for (const l of lag) expect(l).toBeLessThanOrEqual(MAX_LAG_M + 1e-9);
  });

  it("records the maximum lag and the corner radius at Woody's speed", () => {
    const { lag, render } = run();
    const turn = lag.slice(CORNER_TICK - 5);
    const maxLag = Math.max(...turn);
    const closest = Math.min(...render.map((r) => Math.hypot(r.x - 100, r.y - 0)));
    const radius = closest / (Math.SQRT2 - 1);
    // Measured 2026-11-18 at 50 m/s, 60 Hz: max lag 2.000 m (the clamp binds), closest approach 1.211 m, radius about 2.9 m.
    expect(closest).toBeGreaterThan(0.5);
    expect(maxLag).toBeLessThanOrEqual(MAX_LAG_M + 1e-9);
    expect(radius).toBeGreaterThan(0);
  });

  it("the sim reaches the identical GameState with and without render smoothing", () => {
    const ctx = { maze, index: buildMazeIndex(maze), config: DEFAULT_CONFIG };
    const play = (render: boolean): GameState => {
      let s = createRound(ctx, 0);
      const h = render ? buildScene(maze) : null;
      for (let i = 0; i < 400; i++) {
        const events: InputEvent[] = i === 0 ? [{ type: "dir", dir: "right" }] : i === 90 ? [{ type: "dir", dir: "up" }] : [];
        const prev = s;
        s = step(s, ctx, events).state;
        if (h) updateScene(h, prev, s, 0.5, false, i);
      }
      return s;
    };
    expect(play(true)).toEqual(play(false));
  });
});
