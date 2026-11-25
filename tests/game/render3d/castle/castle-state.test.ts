// characters-feel-world task 2.4 (Requirements 18.4, 18.5, 21.3): castle state machine, uniforms and live wiring.
// **Validates: Requirements 18.4, 18.5, 21.3**
import fc from "fast-check";
import { CustomBlending, type MeshStandardMaterial } from "three";
import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG } from "../../../../game/config";
import { CASTLE_RENDER_ORDER } from "../../../../game/render3d/castle/castle-scene";
import {
  ACTIVE_HOLD_TICKS, castleUniforms, GLOW_RAMP_TICKS, IDLE_OPACITY, INITIAL_CASTLE_STATUS, stepCastleState,
  type CastleStatus,
} from "../../../../game/render3d/castle/castle-state";
import { buildScene, disposeScene, updateScene } from "../../../../game/render3d/scene";
import { countScene } from "../../../../game/render3d/scene-stats";
import { buildMazeIndex } from "../../../../planner/maze-index";
import { createRound, type GameState } from "../../../../game/sim/state";
import { buildSyntheticMaze } from "../../../support/synthetic-maze";
import { syntheticCity } from "../../../support/synthetic-city";

const maze = buildSyntheticMaze({ cols: 4, rows: 4, spacing: 60, seed: 5 });
const round = createRound({ maze, index: buildMazeIndex(maze), config: DEFAULT_CONFIG }, 0);
const monsters = round.monsters;

/** Runs the machine over a scripted per-tick `anyLeapActive` sequence; returns the status after each tick. */
function run(script: boolean[], screen: GameState["screen"] = "playing"): CastleStatus[] {
  let s = INITIAL_CASTLE_STATUS;
  return script.map((leap, t) => (s = stepCastleState(s, monsters, screen, leap, t)));
}

describe("stepCastleState", () => {
  it("is hidden with no monsters or during the countdown, idle once playing", () => {
    expect(stepCastleState(INITIAL_CASTLE_STATUS, [], "playing", false, 0).state).toBe("hidden");
    expect(run([false, false], "countdown").map((s) => s.state)).toEqual(["hidden", "hidden"]);
    expect(run([false, false]).map((s) => s.state)).toEqual(["idle", "idle"]);
  });

  it("goes idle -> active on a leap and back to idle exactly 120 ticks after the last leap tick", () => {
    const script = [false, false, true, true, true, ...Array<boolean>(ACTIVE_HOLD_TICKS + 5).fill(false)];
    const out = run(script).map((s) => s.state);
    expect(out[1]).toBe("idle");
    expect(out[2]).toBe("active");
    const lastLeap = 4;
    expect(out[lastLeap + ACTIVE_HOLD_TICKS - 1]).toBe("active");
    expect(out[lastLeap + ACTIVE_HOLD_TICKS]).toBe("idle");
  });

  it("a new leap inside the hold keeps it active and restarts the 120 ticks", () => {
    const script = [true, ...Array<boolean>(100).fill(false), true, ...Array<boolean>(ACTIVE_HOLD_TICKS + 2).fill(false)];
    const out = run(script).map((s) => s.state);
    expect(out[101]).toBe("active");
    expect(out[101 + ACTIVE_HOLD_TICKS - 1]).toBe("active");
    expect(out[101 + ACTIVE_HOLD_TICKS]).toBe("idle");
  });

  it("returns to hidden on a countdown (reset) and then idle again", () => {
    let s = run([true, true]).at(-1)!;
    s = stepCastleState(s, monsters, "countdown", false, 2);
    expect(s.state).toBe("hidden");
    s = stepCastleState(s, monsters, "playing", false, 3);
    expect(s.state).toBe("idle");
  });

  it("property: never active without a leap in the last 120 ticks", () => {
    fc.assert(
      fc.property(fc.array(fc.boolean(), { minLength: 1, maxLength: 400 }), (script) => {
        const out = run(script);
        out.forEach((s, t) => {
          const recent = script.slice(Math.max(0, t - ACTIVE_HOLD_TICKS + 1), t + 1).some(Boolean);
          expect(s.state === "active").toBe(recent);
        });
      }),
      { numRuns: 100 },
    );
  });
});

describe("castleUniforms", () => {
  it("idle is 0.4 opacity (Forest, 2026-11-24; was 0.25) and no glow; active is opacity 1 with the glow ramping to 1 over 20 ticks", () => {
    const idle = run([false]).at(-1)!;
    expect(castleUniforms(idle, 50)).toEqual({ opacity: IDLE_OPACITY, glowIntensity: 0, visible: true });
    const active: CastleStatus = { state: "active", sinceTick: 100, lastLeapTick: 100 };
    expect(castleUniforms(active, 100).glowIntensity).toBe(0);
    expect(castleUniforms(active, 100 + GLOW_RAMP_TICKS / 2).glowIntensity).toBeCloseTo(0.5, 9);
    expect(castleUniforms(active, 100 + GLOW_RAMP_TICKS)).toEqual({ opacity: 1, glowIntensity: 1, visible: true });
    expect(castleUniforms(active, 5000).glowIntensity).toBe(1);
    expect(castleUniforms(INITIAL_CASTLE_STATUS, 0).visible).toBe(false);
  });

  it("eases down to idle after the hold instead of jumping", () => {
    const fading: CastleStatus = { state: "idle", sinceTick: 300, lastLeapTick: 180 };
    expect(castleUniforms(fading, 300)).toEqual({ opacity: 1, glowIntensity: 1, visible: true });
    expect(castleUniforms(fading, 300 + GLOW_RAMP_TICKS)).toEqual({ opacity: IDLE_OPACITY, glowIntensity: 0, visible: true });
  });

  it("property: opacity in [IDLE_OPACITY = 0.4, 1] and glow in [0, 1] for any status while visible", () => {
    fc.assert(
      fc.property(
        fc.constantFrom("idle", "active"), fc.integer({ min: 0, max: 1000 }), fc.integer({ min: -1, max: 1000 }),
        fc.integer({ min: 0, max: 2000 }),
        (state, since, last, tick) => {
          const u = castleUniforms({ state, sinceTick: since, lastLeapTick: last }, tick);
          expect(u.opacity).toBeGreaterThanOrEqual(IDLE_OPACITY - 1e-12);
          expect(u.opacity).toBeLessThanOrEqual(1);
          expect(u.glowIntensity).toBeGreaterThanOrEqual(0);
          expect(u.glowIntensity).toBeLessThanOrEqual(1);
        },
      ),
      { numRuns: 100 },
    );
  });
});

describe("castle state in updateScene (live path)", () => {
  it("writes opacity and emissiveIntensity: idle 0.4 / 0 (Forest, 2026-11-24; was 0.25), active 1 / ramping, scripted anyLeapActive", () => {
    const h = buildScene(maze, syntheticCity(maze));
    const mat = h.castle.mesh.material as MeshStandardMaterial;
    const at = (tick: number, screen: GameState["screen"] = "playing"): GameState => ({ ...round, screen, tick });
    const script = new Map<number, boolean>([[10, true], [11, true]]);
    h.castle.leapActive = (_s, tick) => script.get(tick) ?? false;
    try {
      updateScene(h, at(0, "countdown"), at(0, "countdown"), 0, false, 0);
      expect(h.castle.mesh.visible).toBe(false);
      updateScene(h, at(1), at(1), 0, false, 1);
      expect(h.castle.mesh.visible).toBe(true);
      expect(mat.opacity).toBe(IDLE_OPACITY);
      expect(mat.emissiveIntensity).toBe(0);
      updateScene(h, at(10), at(10), 0, false, 10);
      expect(mat.opacity).toBe(1);
      expect(mat.emissiveIntensity).toBe(0);
      updateScene(h, at(20), at(20), 0, false, 20);
      expect(mat.opacity).toBe(1);
      expect(mat.emissiveIntensity).toBeGreaterThan(0);
      const back = 11 + ACTIVE_HOLD_TICKS;
      updateScene(h, at(back - 1), at(back - 1), 0, false, 0);
      expect(mat.opacity).toBe(1); // still active one tick before the hold ends
      updateScene(h, at(back), at(back), 0, false, 0);
      expect(h.castle.status.state).toBe("idle");
      updateScene(h, at(back + GLOW_RAMP_TICKS), at(back + GLOW_RAMP_TICKS), 0, false, 0);
      expect(mat.opacity).toBe(IDLE_OPACITY);
      expect(mat.emissiveIntensity).toBe(0);
    } finally {
      disposeScene(h);
    }
  });

  it("does not use the transparent list, adds no draw call, and draws after the actors", () => {
    const h = buildScene(maze, syntheticCity(maze));
    const mat = h.castle.mesh.material as MeshStandardMaterial;
    expect(mat.transparent).toBe(false);
    expect(mat.blending).toBe(CustomBlending);
    expect(mat.depthWrite).toBe(true);
    expect(h.castle.mesh.renderOrder).toBe(CASTLE_RENDER_ORDER);
    expect(h.castle.mesh.renderOrder).toBeGreaterThan(h.woody.root.children[0]?.renderOrder ?? 20);
    expect(countScene(h.castle.mesh).drawCalls).toBe(1);
    const idle = { ...round, screen: "playing" as const, tick: 1 };
    updateScene(h, idle, idle, 0, false, 1);
    const idleCalls = countScene(h.scene).drawCalls;
    h.castle.leapActive = () => true;
    updateScene(h, idle, { ...idle, tick: 2 }, 0, false, 2);
    expect(h.castle.status.state).toBe("active");
    expect(mat.transparent).toBe(false);
    expect(countScene(h.scene).drawCalls).toBe(idleCalls);
    disposeScene(h);
  });
});
