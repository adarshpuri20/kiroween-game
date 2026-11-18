// **Validates: Requirements 9** (characters-feel-world task 4.2, proximity tension)
import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG } from "../../../game/config";
import {
  DEFAULT_MAX_DIST_M, HEARTBEAT_PERIOD_TICKS, heartbeatAlpha, proximityTension, TENSION_STATIC_GAIN, tintLevel,
} from "../../../game/render3d/proximity-tension";
import { createTension, nearestActiveDistM, pushTension, updateTension } from "../../../game/render3d/proximity-wiring";
import { GradeOutputPass } from "../../../game/render3d/pipeline/grade-pass";
import { buildScene, updateScene } from "../../../game/render3d/scene";
import { pushDeathLook } from "../../../game/render3d/death-look";
import { createVignette } from "../../../game/render3d/vignette";
import { createRound, type GameState } from "../../../game/sim/state";
import type { MonsterState } from "../../../game/sim/monster-state";
import { distancesFrom } from "../../../planner/distances";
import { buildMazeIndex } from "../../../planner/maze-index";
import { gaslampAvailable, gaslampMaze } from "../../support/gaslamp";

describe("proximityTension and heartbeatAlpha", () => {
  it("is 1 at distance 0, 0 at and beyond the maximum, and non-increasing", () => {
    expect(proximityTension(0, 300)).toBe(1);
    expect(proximityTension(DEFAULT_MAX_DIST_M)).toBe(0);
    expect(proximityTension(1e6)).toBe(0);
    expect(proximityTension(150, 300)).toBeCloseTo(0.25, 12);
    let prev = 2;
    for (let d = 0; d <= 400; d += 7) {
      const t = proximityTension(d);
      expect(t).toBeLessThanOrEqual(prev);
      expect(t).toBeGreaterThanOrEqual(0);
      prev = t;
    }
  });

  it("heartbeat peaks a quarter period in, is 0 on the off half, and is 0 under Reduce_Motion or with no tension", () => {
    expect(heartbeatAlpha(HEARTBEAT_PERIOD_TICKS / 4, 0.8, false)).toBeCloseTo(0.8, 12);
    expect(heartbeatAlpha((HEARTBEAT_PERIOD_TICKS * 3) / 4, 0.8, false)).toBe(0);
    expect(heartbeatAlpha(18, 0.8, true)).toBe(0);
    expect(heartbeatAlpha(18, 0, false)).toBe(0);
  });

  it("tintLevel is a static fraction of the tension under Reduce_Motion and stays within the tension otherwise", () => {
    const a = tintLevel(0.6, 5, true);
    expect(a).toBeCloseTo(0.6 * TENSION_STATIC_GAIN, 12);
    expect(tintLevel(0.6, 41, true)).toBe(a);
    for (let k = 0; k < HEARTBEAT_PERIOD_TICKS; k++) {
      const v = tintLevel(0.6, k, false);
      expect(v).toBeGreaterThan(0);
      expect(v).toBeLessThanOrEqual(0.6 + 1e-12);
    }
    expect(tintLevel(0, 18, false)).toBe(0);
  });
});

describe("proximity tension live path (buildScene + updateScene)", () => {
  const ready = gaslampAvailable && gaslampMaze;
  const cfg = DEFAULT_CONFIG;

  function setup() {
    const maze = gaslampMaze!;
    const index = buildMazeIndex(maze);
    const base = createRound({ maze, index, config: cfg }, 0);
    const c = maze.corridors[0]!;
    const woodyPos = { kind: "corridor" as const, corridorId: c.id, distance: 1 };
    const dist = distancesFrom(index, woodyPos);
    if (!dist.ok) throw new Error("distances");
    let far = maze.den;
    for (const [j, mm] of dist.value) if (mm > (dist.value.get(far) ?? 0)) far = j;
    const near = { kind: "corridor" as const, corridorId: c.id, distance: Math.min(c.length, 31) };
    const farPos = { kind: "junction" as const, junctionId: far };
    const make = (pos: MonsterState["pos"], over: Partial<MonsterState> = {}, screen: GameState["screen"] = "playing", tick = 200): GameState => ({
      ...base, tick, screen, woody: { ...base.woody, pos: woodyPos },
      monsters: base.monsters.map((m, i) => (i === 0 ? { ...m, pos, released: true, ...over } : { ...m, pos: farPos, released: true })),
      timers: { ...base.timers, deathBeat: screen === "deathBeat" ? 40 : 0 },
    });
    return { maze, index, make, near, farPos, farM: dist.value.get(far)! / 1000 };
  }

  it("the far test junction is beyond the tension range (else the far case below proves nothing)", () => {
    if (!ready) return;
    expect(setup().farM).toBeGreaterThan(DEFAULT_MAX_DIST_M);
  });

  it("the tint rises when a released monster is near, and is 0 when all are far or held in the den", () => {
    if (!ready) return;
    const { maze, make, near, farPos } = setup();
    const h = buildScene(maze);
    const tint = (s: GameState, tick = 18) => { updateScene(h, s, s, 0, false, tick); return h.tension.tint; };
    expect(tint(make(farPos, {}, "playing", 1))).toBe(0);
    expect(tint(make(near, { denWait: 5 }, "playing", 2))).toBe(0);
    expect(tint(make(near, { released: false }, "playing", 3))).toBe(0);
    expect(tint(make(near, { mode: "frightened" }, "playing", 4))).toBe(0);
    expect(tint(make(near, {}, "playing", 5))).toBeGreaterThan(0.3); // 30 m: tension 0.81, on the heartbeat peak
    expect(h.tension.distM).toBeCloseTo(30, 6);
  });

  it("is static under Reduce_Motion and pulses without it", () => {
    if (!ready) return;
    const { maze, make, near } = setup();
    const h = buildScene(maze);
    const s = make(near);
    const seen = new Set<number>();
    const moving = new Set<number>();
    for (let t = 0; t < HEARTBEAT_PERIOD_TICKS; t++) {
      updateScene(h, s, s, 0, true, t);
      seen.add(h.tension.tint);
      updateScene(h, s, s, 0, false, t);
      moving.add(h.tension.tint);
    }
    expect(seen.size).toBe(1);
    expect(moving.size).toBeGreaterThan(1);
  });

  it("does not alter the death look: tension is 0 on deathBeat and gameOver and the death uniforms are untouched", () => {
    if (!ready) return;
    const { maze, make, near } = setup();
    const h = buildScene(maze);
    const pass = new GradeOutputPass();
    const vignette = createVignette();
    for (const screen of ["deathBeat", "gameOver"] as const) {
      const s = make(near, {}, screen);
      updateScene(h, s, s, 0, false, 18);
      expect(h.tension.tint).toBe(0);
      pushDeathLook([pass], vignette.uniforms, h.fx);
      const before = [pass.uniforms["uGrey"]!.value, pass.uniforms["uVigMax"]!.value, vignette.uniforms["uWash"]!.value, vignette.uniforms["uMax"]!.value];
      pushTension([pass], vignette.uniforms, h.tension);
      expect([pass.uniforms["uGrey"]!.value, pass.uniforms["uVigMax"]!.value, vignette.uniforms["uWash"]!.value, vignette.uniforms["uMax"]!.value]).toEqual(before);
      expect(pass.uniforms["uTension"]!.value).toBe(0);
      expect(vignette.uniforms["uTension"]!.value).toBe(0);
    }
    const p = make(near);
    updateScene(h, p, p, 0, false, 18);
    pushTension([pass], vignette.uniforms, h.tension);
    expect(pass.uniforms["uTension"]!.value).toBe(h.tension.tint);
    expect(vignette.uniforms["uTension"]!.value).toBe(h.tension.tint);
    vignette.dispose();
  });

  it("runs the path distance once per sim tick, and reports its per-call cost", () => {
    if (!ready) return;
    const { index, make, near } = setup();
    const t = createTension();
    const s = make(near);
    for (let f = 0; f < 5; f++) updateTension(t, index, s, f, false);
    expect(t.runs).toBe(1);
    updateTension(t, index, { ...s, tick: s.tick + 1 }, 6, false);
    expect(t.runs).toBe(2);
    const N = 200;
    const t0 = performance.now();
    for (let i = 0; i < N; i++) nearestActiveDistM(index, s);
    console.info(`proximity path distance: ${((performance.now() - t0) / N).toFixed(3)} ms per call, ${index.junctions.size} junctions`);
  });
});
