// characters-feel-world task 15.6 (G.6, Property 56): the Walk_Pose never feeds the sim. A seeded sim run gives the
// same states with the renderer (and so the walk) absent and present, with Reduce_Motion on and off, and the scene
// never writes the states it reads. `game/sim` and the planner do not import the renderer.
// **Validates: Requirements 38.13, 38.14, 4.4**
import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG } from "../../../../../game/config";
import type { Dir, InputEvent } from "../../../../../game/sim/events";
import { step } from "../../../../../game/sim/step";
import { createRound, type GameState, type SimContext } from "../../../../../game/sim/state";
import { buildScene, updateScene } from "../../../../../game/render3d/scene";
import { buildMazeIndex } from "../../../../../planner/maze-index";
import { hash32 } from "../../../../../game/hash32";
import { buildSyntheticMaze } from "../../../../support/synthetic-maze";
import { syntheticCity } from "../../../../support/synthetic-city";

const maze = buildSyntheticMaze({ cols: 5, rows: 5, spacing: 80, seed: 7 });
const ctx: SimContext = { maze, index: buildMazeIndex(maze), config: DEFAULT_CONFIG };
const TICKS = 900;
const DIRS: Dir[] = ["up", "down", "left", "right"];

/** Seeded input script: a direction press every 20 ticks, from `hash32`. No Math.random. */
function inputs(t: number): InputEvent[] {
  return t % 20 === 0 ? [{ type: "dir", dir: DIRS[hash32(t, 99) % 4]! }] : [];
}

function deepFreeze<T>(v: T): T {
  if (v && typeof v === "object") { Object.values(v as object).forEach(deepFreeze); Object.freeze(v); }
  return v;
}

/** Runs the sim; `scene` mode also draws every tick from frozen copies of the states. Returns the JSON of every state. */
function simulate(mode: "none" | "scene", rm: boolean): { log: string[]; phase: number } {
  let state: GameState = createRound(ctx, 0);
  const h = mode === "scene" ? buildScene(maze, syntheticCity(maze)) : null;
  const log: string[] = [];
  let phase = 0;
  for (let t = 0; t < TICKS; t++) {
    const prev = state;
    state = step(state, ctx, inputs(t)).state;
    log.push(JSON.stringify(state));
    if (h) {
      const a = deepFreeze(JSON.parse(JSON.stringify(prev)) as GameState);
      const b = deepFreeze(JSON.parse(JSON.stringify(state)) as GameState);
      updateScene(h, a, b, 0.5, rm, state.tick);
      phase += h.walks.reduce((s, w) => s + w.state.phase, 0);
    }
  }
  return { log, phase };
}

describe("Property 56: the sim is independent of the Walk_Pose (Requirement 38.14)", () => {
  const plain = simulate("none", false);

  it("the same seed and inputs give identical states with the walk absent, present, and with Reduce_Motion on and off", () => {
    const off = simulate("scene", false);
    const on = simulate("scene", true);
    expect(off.phase, "the walk really ran").toBeGreaterThan(0);
    expect(on.phase, "the walk really ran under Reduce_Motion").toBeGreaterThan(0);
    expect(off.log).toEqual(plain.log);
    expect(on.log).toEqual(plain.log);
    const last = JSON.parse(plain.log[TICKS - 1]!) as GameState;
    expect(last.tick).toBe(TICKS);
  });

  it("the scene reads frozen states without writing them (a write would throw in strict mode)", () => {
    expect(() => simulate("scene", false)).not.toThrow();
  });

  it("no file under game/sim, planner or maze imports the renderer or the walk", () => {
    for (const dir of ["game/sim", "planner", "maze"]) {
      for (const f of readdirSync(dir, { recursive: true, encoding: "utf8" }).filter((n) => n.endsWith(".ts"))) {
        const src = readFileSync(`${dir}/${f}`, "utf8");
        expect(/from\s+["'][^"']*(render3d|render\/|three["'])/.test(src), `${dir}/${f}`).toBe(false);
      }
    }
  });
});
