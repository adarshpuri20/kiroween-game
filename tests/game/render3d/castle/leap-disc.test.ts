// Gate H first pass, finding 4: a monster in the air (leap or return flight) draws no ground disc, no spotlight pool and
// no contact blob, because they would sit on empty space beside the map. They come back on landing. Live path through
// buildScene/updateScene; render only.
// **Validates: Requirements 19.3, 19.9, 21.1**
import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG } from "../../../../game/config";
import { isAirborne } from "../../../../game/render3d/castle/leap-arc";
import { buildScene, disposeScene, updateScene, type SceneHandle } from "../../../../game/render3d/scene";
import { step } from "../../../../game/sim/step";
import { createRound, type GameState, type SimContext } from "../../../../game/sim/state";
import { makeCtx } from "../../../support/sim-run";
import { buildSyntheticMaze } from "../../../support/synthetic-maze";

const maze = buildSyntheticMaze({ cols: 4, rows: 4, spacing: 60, seed: 5 });
const noCatch = makeCtx(maze, { ...DEFAULT_CONFIG, catchRadius: -1 });
const withCatch = makeCtx(maze);

function run(ctx: SimContext, s: GameState, n: number): GameState[] {
  const out = [s];
  for (let k = 0; k < n; k++) { s = step(s, ctx, []).state; out.push(s); }
  return out;
}

/**
 * Diameter and ground position of an instance, read from the raw matrix (the flat disc matrix has the radius in its
 * first column; a hidden instance has a zero matrix, which `decompose` would misreport as scale 1).
 */
function instance(mesh: { instanceMatrix: { array: ArrayLike<number> } }, index: number): { d: number; x: number; z: number } {
  const a = mesh.instanceMatrix.array;
  const o = index * 16;
  return { d: Math.hypot(a[o]!, a[o + 1]!, a[o + 2]!) * 2, x: a[o + 12]!, z: a[o + 14]! };
}

/** The three ground things under monster 0: disc, spotlight pool, contact blob. */
function groundThings(h: SceneHandle): { name: string; d: number; x: number; z: number }[] {
  const g = h.discs;
  return [
    { name: "disc", ...instance(g.mesh, g.base + 1) },
    { name: "pool", ...instance(g.mesh, g.base + g.capacity + 1) },
    { name: "blob", ...instance(h.blobs.mesh, 1) },
  ];
}

function drawAll(h: SceneHandle, states: GameState[], each: (s: GameState) => void): void {
  states.forEach((s, k) => {
    updateScene(h, states[Math.max(0, k - 1)]!, s, 0, false, s.tick);
    each(s);
  });
}

/** Airborne frames must show nothing, except the Den_Entry landing pulse, which is on the street. */
function checkFrames(
  h: SceneHandle, states: GameState[], phases = new Set<string>(),
): { airborne: number; hidden: number; grounded: number } {
  const den = h.castle.placement.denEntryScene;
  const out = { airborne: 0, hidden: 0, grounded: 0 };
  drawAll(h, states, (s) => {
    const slot = h.castle.leaps.slots[0]!;
    phases.add(slot.phase);
    const things = groundThings(h);
    if (isAirborne(slot.phase)) {
      out.airborne++;
      let drawn = false;
      for (const t of things) {
        if (t.d <= 0) continue;
        drawn = true;
        // only the Den_Entry landing pulse may be drawn: on the street, never under the flying body
        expect(t.name, `tick ${s.tick}`).not.toBe("blob");
        expect(Math.hypot(t.x - den.x, t.z - den.z), `${t.name} at tick ${s.tick}`).toBeLessThan(1e-3);
      }
      if (!drawn) out.hidden++;
    } else if (s.tick >= 1 && s.monsters[0]!.released) {
      out.grounded++;
      const root = h.monsters[0]!.root.position;
      const disc = things[0]!;
      expect(disc.d, `disc after landing, tick ${s.tick}`).toBeGreaterThan(0);
      expect(Math.hypot(disc.x - root.x, disc.z - root.z)).toBeLessThan(1e-3); // matrices are Float32
    }
  });
  return out;
}

describe("ground disc, pool and blob while a monster is airborne (live path)", () => {
  it("leap from the castle: hidden on every airborne tick, back after landing", () => {
    const states = run(noCatch, createRound(noCatch, 0), 330);
    const h = buildScene(maze);
    try {
      const r = checkFrames(h, states);
      expect(r.airborne).toBeGreaterThanOrEqual(55);
      expect(r.hidden).toBeGreaterThanOrEqual(50); // all but the last landing-pulse ticks
      expect(r.grounded).toBeGreaterThan(20);
    } finally {
      disposeScene(h);
    }
  });

  it("return flight after a frightened catch: hidden in flight, then the leap, then back on the street", () => {
    const base = createRound(withCatch, 0);
    const at = { kind: "junction" as const, junctionId: withCatch.maze.puppyStart };
    const monsters = base.monsters.map((m, i) => i === 0 ? { ...m, released: true, mode: "frightened" as const, pos: at } : m);
    const start: GameState = {
      ...base, screen: "playing", releaseClock: 130,
      timers: { ...base.timers, countdown: 0, grace: 0, frightened: 600 }, monsters,
    };
    const caught = step(start, withCatch, []).state;
    const states = [start, caught, ...run(noCatch, caught, 200).slice(1)];
    const h = buildScene(maze);
    try {
      const phases = new Set<string>();
      const r = checkFrames(h, states, phases);
      expect(phases.has("return")).toBe(true);
      expect(phases.has("leap")).toBe(true);
      expect(r.airborne).toBeGreaterThanOrEqual(140); // 90 return + 60 leap
      expect(r.hidden).toBeGreaterThanOrEqual(130);
      expect(r.grounded).toBeGreaterThan(0);
    } finally {
      disposeScene(h);
    }
  });
});
