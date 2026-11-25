// Live path (task 15.7, G.8, Requirement 38.22): in a real `buildScene`, every actor carries a WalkState and a
// Walk_Pose, and as the distance travelled grows the Gait_Phase and the pose change with it. Distance drives the phase:
// doubling the ground speed doubles the phase gained over the same frames, and a standing actor gains nothing.
// **Validates: Requirements 38.3, 38.22**
import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG } from "../../../../../game/config";
import { gaitProfile, GAIT_ACTORS } from "../../../../../game/render3d/characters/gait/gait-profile";
import { buildScene, updateScene } from "../../../../../game/render3d/scene";
import { createRound, type GameState } from "../../../../../game/sim/state";
import type { Position } from "../../../../../planner/types";
import { buildMazeIndex, positionToXY } from "../../../../../planner/maze-index";
import { buildSyntheticMaze } from "../../../../support/synthetic-maze";
import { syntheticCity } from "../../../../support/synthetic-city";

const maze = buildSyntheticMaze({ cols: 4, rows: 4, spacing: 300, seed: 0 });
const index = buildMazeIndex(maze);
const base = createRound({ maze, index, config: DEFAULT_CONFIG }, 0);
const c = maze.corridors[0]!;
const at = (distance: number): Position => ({ kind: "corridor", corridorId: c.id, distance });
const heading = (() => {
  const a = positionToXY(index, at(1)), b = positionToXY(index, at(2));
  const l = Math.hypot(b.x - a.x, b.y - a.y);
  return { x: (b.x - a.x) / l, y: (b.y - a.y) / l };
})();

function state(tick: number, dist: (slot: number) => number): GameState {
  return {
    ...base, tick, screen: "playing",
    woody: { ...base.woody, pos: at(dist(0)), heading },
    monsters: base.monsters.map((m, i) => ({ ...m, denWait: 0, released: true, pos: at(dist(i + 1)) })),
  };
}

const SETTLE = 60;
type Sample = { phase: number; bobY: number; shiftZ: number; hip: number; knee: number };

/** Walks every actor at `mul` times its reference speed; samples every 10 frames from frame 30. Optionally stands still after. */
function run(mul: number, frames: number, standFrames = 0): { samples: Sample[][]; held: number[]; h: ReturnType<typeof buildScene> } {
  const h = buildScene(maze, syntheticCity(maze));
  const samples: Sample[][] = GAIT_ACTORS.map(() => []);
  const dist = (k: number, f: number): number => 5 + (f * mul * gaitProfile(GAIT_ACTORS[k]!, "active").refSpeedMps) / 60;
  let prev = state(0, (k) => dist(k, 0));
  for (let f = 1; f <= frames; f++) {
    const s = state(f, (k) => dist(k, f));
    updateScene(h, prev, s, 0, false, f);
    prev = s;
    if (f >= 30 && f % 10 === 0) {
      GAIT_ACTORS.forEach((_a, k) => {
        const w = h.walks[k]!;
        samples[k]!.push({ phase: w.state.phase, bobY: w.pose.bobY, shiftZ: w.pose.shiftZ, hip: w.pose.limb[0]!, knee: w.pose.limb[1]! });
      });
    }
  }
  // After the sim stops, the follower still catches up with the held position for a few frames (rendered distance, so
  // the phase still moves). Let it settle for SETTLE frames, then measure the gain over the remaining `standFrames`.
  let before: number[] = [];
  for (let f = frames + 1; f <= frames + SETTLE + standFrames; f++) {
    if (f === frames + SETTLE + 1) before = GAIT_ACTORS.map((_a, k) => h.walks[k]!.state.phase);
    const s = state(f, (k) => dist(k, frames));
    updateScene(h, prev, s, 0, false, f);
    prev = s;
  }
  const held = GAIT_ACTORS.map((_a, k) => (before.length ? h.walks[k]!.state.phase - before[k]! : 0));
  return { samples, held, h };
}

describe("live path: the Walk_Pose follows the distance travelled (Requirement 38.22)", () => {
  it("gives every actor a WalkState and a Walk_Pose of the right shape", () => {
    const h = buildScene(maze, syntheticCity(maze));
    expect(h.walks.length).toBe(GAIT_ACTORS.length);
    for (const w of h.walks) {
      expect(w.state).toBeDefined();
      expect(w.pose.limb).toBeInstanceOf(Float32Array);
      expect(w.pose.limb.length).toBe(16);
      expect(w.pose.contact.length).toBe(4);
    }
  });

  it("changes the Gait_Phase and the pose as the distance grows, for every actor", () => {
    const { samples } = run(1, 130);
    GAIT_ACTORS.forEach((a, k) => {
      const s = samples[k]!;
      expect(s.length).toBeGreaterThanOrEqual(8);
      for (let i = 1; i < s.length; i++) expect(s[i]!.phase, `${a} phase at sample ${i}`).toBeGreaterThan(s[i - 1]!.phase);
      const span = (f: (x: Sample) => number): number => Math.max(...s.map(f)) - Math.min(...s.map(f));
      expect(span((x) => x.bobY), `${a} bob`).toBeGreaterThan(1e-3);
      expect(span((x) => x.shiftZ), `${a} shift`).toBeGreaterThan(1e-4);
      for (const key of ["hip", "knee"] as const) expect(span((x) => x[key]), `${a} ${key}`).toBeGreaterThan(1e-3);
    });
  });

  it("gains phase in proportion to distance: double the ground speed, double the phase; standing gains none", () => {
    const slow = run(1, 130, 20);
    const fast = run(2, 130);
    GAIT_ACTORS.forEach((a, k) => {
      const gain = (r: typeof slow): number => r.samples[k]![r.samples[k]!.length - 1]!.phase - r.samples[k]![0]!.phase;
      const ratio = gain(fast) / gain(slow);
      expect(ratio, `${a} phase gain ratio`).toBeGreaterThan(1.7);
      expect(ratio, `${a} phase gain ratio`).toBeLessThan(2.3);
      // The follower converges on the held position asymptotically, so allow a residue far under one step.
      expect(Math.abs(slow.held[k]!), `${a} phase while standing`).toBeLessThan(1e-6);
    });
  });
});
