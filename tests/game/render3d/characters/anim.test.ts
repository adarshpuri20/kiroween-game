// characters-feel-world task 1.9: animation functions and their wiring into the real scene.
// **Validates: Requirements 4.1, 4.2, 4.3, 4.4**
import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG } from "../../../../game/config";
import {
  caughtPose, chaseLean, CHASE_THRESHOLD, idlePose, IDLE_PERIOD_TICKS, runPose, RUN_PERIOD_TICKS,
} from "../../../../game/render3d/characters/anim";
import {
  advanceTravel, createTravel, GAIT_TAU_S, MAX_STEP_M, STRIDE_M, stepGait,
} from "../../../../game/render3d/characters/anim-rig";
import type { Position } from "../../../../planner/types";
import { buildScene, updateScene } from "../../../../game/render3d/scene";
import { buildMazeIndex } from "../../../../planner/maze-index";
import { createRound, type GameState } from "../../../../game/sim/state";
import { buildSyntheticMaze } from "../../../support/synthetic-maze";
import { syntheticCity } from "../../../support/synthetic-city";

const EMPTY = { boneDeltas: {} };

describe("anim functions", () => {
  it("exports the periods", () => {
    expect(IDLE_PERIOD_TICKS).toBe(90);
    expect(RUN_PERIOD_TICKS).toBe(20);
  });

  it("idlePose breathes within 0.04, repeats each period and offsets by slot", () => {
    const a = idlePose(0, 0, false);
    expect(Object.keys(a.boneDeltas).length).toBeGreaterThan(0);
    for (let t = 0; t < 200; t++) expect(Math.abs(idlePose(t, 2, false).boneDeltas.body!.rz!)).toBeLessThanOrEqual(0.04 + 1e-12);
    expect(idlePose(13, 1, false)).toEqual(idlePose(13 + IDLE_PERIOD_TICKS, 1, false));
    expect(idlePose(5, 0, false).boneDeltas.body!.rz).not.toBe(idlePose(5, 1, false).boneDeltas.body!.rz);
  });

  it("runPose follows the phase argument, not a tick, and scales with speed", () => {
    const at = (phase: number, speed = 50) => runPose(phase, 0, speed, false).boneDeltas.legs!.rz!;
    expect(at(0.25)).toBeCloseTo(0.5, 12);
    expect(at(1.25)).toBeCloseTo(at(0.25), 12);
    expect(at(0.25, 10)).toBeCloseTo(0.25, 12);
    expect(at(0.25, 0)).toBe(0);
    expect(runPose(0.1, 0, 50, false)).toEqual(runPose(0.1, 0, 50, false));
  });

  it("chaseLean tilts forward by up to 0.26 and never reverses with speed", () => {
    expect(chaseLean(0, false).boneDeltas.body!.rz).toBeCloseTo(0, 12);
    expect(chaseLean(CHASE_THRESHOLD, false).boneDeltas.body!.rz).toBeCloseTo(-0.26, 12);
    expect(chaseLean(CHASE_THRESHOLD * 5, false).boneDeltas.body!.rz).toBeCloseTo(-0.26, 12);
    expect(chaseLean(15, false).boneDeltas.body!.rz!).toBeGreaterThan(chaseLean(30, false).boneDeltas.body!.rz!);
  });

  it("caughtPose squashes to 0.7 at tick 6, then restores to 1", () => {
    const sx = (t: number) => caughtPose(t, false).boneDeltas.body!.sx!;
    expect(sx(0)).toBe(1);
    expect(sx(3)).toBeCloseTo(0.85, 12);
    expect(sx(6)).toBeCloseTo(0.7, 12);
    expect(sx(12)).toBeGreaterThan(0.7);
    expect(sx(18)).toBe(1);
    expect(sx(100)).toBe(1);
  });

  it("every function returns an empty delta under reduceMotion", () => {
    expect(idlePose(0, 0, true)).toEqual(EMPTY);
    expect(runPose(0.3, 1, 50, true)).toEqual(EMPTY);
    expect(chaseLean(50, true)).toEqual(EMPTY);
    expect(caughtPose(3, true)).toEqual(EMPTY);
  });

  it("travel adds distance in strides, skips the first sample and ignores teleports", () => {
    const t = createTravel(1);
    expect(advanceTravel(t, 0, 0, 0)).toBe(0);
    expect(advanceTravel(t, 0, STRIDE_M, 0)).toBeCloseTo(1, 12);
    expect(advanceTravel(t, 0, 500, 0)).toBeCloseTo(1, 12);
  });

  it("stride scales with the actor factor", () => {
    const t = createTravel(2);
    advanceTravel(t, 0, 0, 0, 1.4);
    advanceTravel(t, 1, 0, 0, 1);
    expect(advanceTravel(t, 0, STRIDE_M * 1.4, 0, 1.4)).toBeCloseTo(1, 12);
    expect(advanceTravel(t, 1, STRIDE_M * 1.4, 0, 1)).toBeCloseTo(1.4, 12);
  });

  it("a step of exactly MAX_STEP_M counts, a longer one adds nothing", () => {
    const t = createTravel(1);
    advanceTravel(t, 0, 0, 0);
    expect(advanceTravel(t, 0, MAX_STEP_M, 0)).toBeCloseTo(MAX_STEP_M / STRIDE_M, 12);
    const before = t.cycles[0]!;
    expect(advanceTravel(t, 0, MAX_STEP_M * 3, 0)).toBe(before);
  });

  it("the phase does not reset or dip at a 90 degree turn", () => {
    const t = createTravel(1);
    let last = advanceTravel(t, 0, 0, 0);
    const path: [number, number][] = [];
    for (let i = 1; i <= 10; i++) path.push([i, 0]);
    for (let i = 1; i <= 10; i++) path.push([10, i]);
    for (const [x, z] of path) {
      const p = advanceTravel(t, 0, x, z);
      expect(p - last).toBeCloseTo(1 / STRIDE_M, 12);
      last = p;
    }
    expect(last).toBeCloseTo(20 / STRIDE_M, 12);
  });

  it("adds no distance under Reduce_Motion", () => {
    const t = createTravel(1);
    advanceTravel(t, 0, 0, 0, 1, true);
    expect(advanceTravel(t, 0, 5, 0, 1, true)).toBe(0);
  });

  it("gait eases towards its target, stays in [0, 1] and never overshoots", () => {
    let g = 0;
    const dt = 1 / 60;
    const trace: number[] = [];
    for (let i = 0; i < 60; i++) { const n = stepGait(g, 1, dt); expect(n).toBeGreaterThan(g); expect(n).toBeLessThanOrEqual(1); trace.push(n - g); g = n; }
    expect(g).toBeGreaterThan(0.99);
    // no pop: the first step is the largest and is the fraction 1 - exp(-dt / tau) of the gap
    expect(trace[0]!).toBeCloseTo(1 - Math.exp(-dt / GAIT_TAU_S), 12);
    expect(trace[0]!).toBeLessThan(0.2);
    for (let i = 0; i < 60; i++) { const n = stepGait(g, 0, dt); expect(n).toBeLessThan(g); expect(n).toBeGreaterThanOrEqual(0); g = n; }
    expect(g).toBeLessThan(0.01);
    expect(stepGait(0.4, 1, 0)).toBe(0.4);
    expect(stepGait(0.4, 1, -1)).toBe(0.4);
  });
});

describe("walk cycle through a junction turn in the built scene", () => {
  const maze = buildSyntheticMaze({ cols: 4, rows: 4, spacing: 60, seed: 0 });
  const index = buildMazeIndex(maze);
  const base = createRound({ maze, index, config: DEFAULT_CONFIG }, 0);
  const junctionXY = (id: number) => maze.junctions.find((j) => j.id === id)!;
  // A corridor ending at junction J and a corridor starting at J that run along different axes.
  let a: (typeof maze.corridors)[number] | undefined;
  let b: (typeof maze.corridors)[number] | undefined;
  for (const ca of maze.corridors) {
    const jx = junctionXY(ca.to), fx = junctionXY(ca.from);
    for (const cb of maze.corridors) {
      if (cb.from !== ca.to || cb === ca) continue;
      const tx = junctionXY(cb.to);
      const axisA = Math.abs(jx.x - fx.x) > Math.abs(jx.y - fx.y);
      const axisB = Math.abs(tx.x - jx.x) > Math.abs(tx.y - jx.y);
      if (axisA !== axisB && !a) { a = ca; b = cb; }
    }
  }
  // Maze metres per tick. With no view the actor factor is 1, so a step is 0.5 / STRIDE_M = 0.05 cycles per frame and
  // the largest legitimate swing change is 2 pi * 0.05 * 0.45 (Woody's limit) = 0.14 rad, plus the gait ramp.
  const STEP = 0.5;
  const walk: Position[] = [];
  for (let d = Math.max(0.5, a!.length - 25); d < a!.length - 0.4; d += STEP) walk.push({ kind: "corridor", corridorId: a!.id, distance: d });
  walk.push({ kind: "junction", junctionId: a!.to });
  for (let d = STEP; d < Math.min(b!.length - 0.4, 25); d += STEP) walk.push({ kind: "corridor", corridorId: b!.id, distance: d });
  const still = walk[walk.length - 1]!;

  function run(frames: Position[], scene = buildScene(maze, syntheticCity(maze))) {
    const swing: number[] = [];
    let prevPos = frames[0]!;
    frames.forEach((pos, k) => {
      const prev: GameState = { ...base, tick: k, woody: { ...base.woody, pos: prevPos } };
      const state: GameState = { ...base, tick: k + 1, woody: { ...base.woody, pos } };
      updateScene(scene, prev, state, 0, false, k);
      swing.push(scene.rigs[0]!.uSwing.value);
      prevPos = pos;
    });
    return { swing, scene };
  }

  it("finds a perpendicular turn", () => { expect(a).toBeDefined(); expect(b).toBeDefined(); });

  // Bound stated: at 60 fps the leg uniform changes by at most 0.2 rad per frame. Woody's swing limit is 0.45 rad,
  // so a full half-cycle in one frame (a pop) would be 0.9 rad.
  const MAX_JUMP = 0.2;

  it("the leg uniform is continuous through the turn", () => {
    const { swing } = run(walk);
    let worst = 0;
    for (let i = 1; i < swing.length; i++) worst = Math.max(worst, Math.abs(swing[i]! - swing[i - 1]!));
    expect(worst).toBeLessThanOrEqual(MAX_JUMP);
    // and the legs do move
    expect(Math.max(...swing.map(Math.abs))).toBeGreaterThan(0.1);
  });

  it("stopping eases the swing to zero over several frames", () => {
    const frames = [...walk];
    for (let i = 0; i < 60; i++) frames.push(still);
    const { swing } = run(frames);
    const n = walk.length;
    const env = (from: number, to: number) => Math.max(...swing.slice(from, to).map(Math.abs));
    // the envelope just after the stop is still non-zero for several frames, then falls to ~0
    expect(env(n, n + 3)).toBeGreaterThan(0.01);
    expect(env(n + 50, n + 60)).toBeLessThan(0.01);
    let worst = 0;
    for (let i = n; i < swing.length; i++) worst = Math.max(worst, Math.abs(swing[i]! - swing[i - 1]!));
    expect(worst).toBeLessThanOrEqual(MAX_JUMP);
  });

  it("holds the legs fixed under Reduce_Motion", () => {
    const scene = buildScene(maze, syntheticCity(maze));
    walk.forEach((pos, k) => {
      const prev: GameState = { ...base, tick: k, woody: { ...base.woody, pos: walk[Math.max(0, k - 1)]! } };
      const state: GameState = { ...base, tick: k + 1, woody: { ...base.woody, pos } };
      updateScene(scene, prev, state, 0, true, k);
      expect(scene.rigs[0]!.uSwing.value).toBe(0);
    });
  });
});

describe("animation in the built scene", () => {
  const maze = buildSyntheticMaze({ cols: 4, rows: 4, spacing: 60, seed: 0 });
  const index = buildMazeIndex(maze);
  const base = createRound({ maze, index, config: DEFAULT_CONFIG }, 0);
  const c = maze.corridors[0]!;
  const at = (distance: number) => ({ kind: "corridor" as const, corridorId: c.id, distance });
  const prev: GameState = {
    ...base, woody: { ...base.woody, pos: at(1) }, monsters: base.monsters.map((m, i) => ({ ...m, pos: at(2 + i) })),
  };
  const state: GameState = {
    ...prev, tick: 30, woody: { ...prev.woody, pos: at(4), heading: { x: 0, y: 1 } },
    monsters: prev.monsters.map((m, i) => ({ ...m, pos: at(5 + 2 * i) })),
  };

  it("moves a leg bone between two frames of the same tick when the actor moves, and not under reduceMotion", () => {
    const scene = buildScene(maze, syntheticCity(maze));
    const drac = scene.rigs[2]!;
    updateScene(scene, prev, state, 0.2, false, 10);
    const first = drac.uSwing.value;
    updateScene(scene, prev, state, 0.8, false, 10);
    expect(drac.uSwing.value).not.toBe(first);

    const quiet = buildScene(maze, syntheticCity(maze));
    updateScene(quiet, prev, state, 0.2, true, 10);
    updateScene(quiet, prev, state, 0.8, true, 10);
    for (const r of quiet.rigs) expect([r.uSwing.value, r.uTail.value, r.uEar.value]).toEqual([0, 0, 0]);
    for (const rig of [quiet.woody, ...quiet.monsters]) expect(rig.inner.rotation.z).toBe(0);
  });

  it("a standing actor breathes (body tilts) with motion on and stays level with reduceMotion", () => {
    const scene = buildScene(maze, syntheticCity(maze));
    updateScene(scene, state, state, 0.5, false, 22);
    expect(scene.monsters[1]!.inner.rotation.z).not.toBe(0);
    updateScene(scene, state, state, 0.5, true, 22);
    expect(scene.monsters[1]!.inner.rotation.z).toBe(0);
  });
});
