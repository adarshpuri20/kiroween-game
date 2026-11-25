// characters-feel-world task 13.2 (Requirements 36.4, 36.5): `actorsOut` really places the actors before sampling.
// Live path: buildScene, a normal draw, then the same calls `run({ actorsOut: true })` makes (placeActorsOut, restoreActors).
// **Validates: Requirements 36.4, 36.5**
import { afterAll, describe, expect, it } from "vitest";
import { DEFAULT_CONFIG } from "../../../../game/config";
import { placeActorsOut, restoreActors, snapActorMotion } from "../../../../game/render3d/frame-check/actors-out";
import type { FrameCheckTarget, LastDraw } from "../../../../game/render3d/frame-check/target";
import { buildScene, disposeScene, updateScene } from "../../../../game/render3d/scene";
import { createMotion } from "../../../../game/render3d/smooth-motion";
import { toScene } from "../../../../game/render3d/world";
import { createRound, type GameState } from "../../../../game/sim/state";
import { buildMazeIndex, positionToXY } from "../../../../planner/maze-index";
import { buildSyntheticMaze } from "../../../support/synthetic-maze";
import { syntheticCity } from "../../../support/synthetic-city";

const maze = buildSyntheticMaze({ cols: 5, rows: 5, spacing: 60, seed: 3 });
const handle = buildScene(maze, syntheticCity(maze));
const index = buildMazeIndex(maze);
const base = createRound({ maze, index, config: DEFAULT_CONFIG }, 0);
const state: GameState = { ...base, monsters: base.monsters.map((m) => ({ ...m, denWait: 0, released: true })) };
afterAll(() => disposeScene(handle));

const last: LastDraw = { prev: state, state, alpha: 0, reduceMotion: false };
const target = { handle, lastDraw: () => last } as unknown as FrameCheckTarget;
const rendered = () => [handle.woody, ...handle.monsters].map((r) => ({ x: r.root.position.x, z: r.root.position.z }));
const spot = (j: number) => {
  const p = positionToXY(index, { kind: "junction", junctionId: j });
  const s = toScene(p.x, p.y, 0);
  return { x: s.x, z: s.z };
};

describe("actorsOut places the actors (task 13.2)", () => {
  it("snapActorMotion makes every motion state not ready, so the next step snaps", () => {
    const h = { motion: [createMotion(), createMotion()] };
    h.motion[0] = { ...h.motion[0]!, ready: true, x: 5 };
    snapActorMotion(h);
    expect(h.motion.every((m) => !m.ready && m.x === 0)).toBe(true);
  });

  it("after a normal draw, placeActorsOut puts Woody and every monster on the chosen junction within 1 mm; restore returns them", () => {
    updateScene(handle, state, state, 0, false, 0); // smoothed positions are now the in-play ones
    const before = rendered();
    const junctions = placeActorsOut(target);
    const after = rendered();
    expect(junctions).toHaveLength(5);
    junctions.forEach((j, i) => {
      const want = spot(j);
      expect(Math.abs(after[i]!.x - want.x)).toBeLessThan(0.001);
      expect(Math.abs(after[i]!.z - want.z)).toBeLessThan(0.001);
    });
    expect(after.some((p, i) => Math.hypot(p.x - before[i]!.x, p.z - before[i]!.z) > 1)).toBe(true);
    restoreActors(target);
    rendered().forEach((p, i) => {
      expect(Math.abs(p.x - before[i]!.x)).toBeLessThan(0.001);
      expect(Math.abs(p.z - before[i]!.z)).toBeLessThan(0.001);
    });
  });

  it("chosen junctions (the junction scan, task 13.3) override the picked ones", () => {
    updateScene(handle, state, state, 0, false, 0);
    const ids = maze.junctions.map((j) => j.id).filter((id) => id !== maze.den).slice(-5).reverse();
    expect(placeActorsOut(target, ids)).toEqual(ids);
    const after = rendered();
    ids.forEach((j, i) => {
      const want = spot(j);
      expect(Math.abs(after[i]!.x - want.x)).toBeLessThan(0.001);
      expect(Math.abs(after[i]!.z - want.z)).toBeLessThan(0.001);
    });
    restoreActors(target);
  });

  it("without actorsOut the smoothing is unchanged: a same-tick redraw keeps the smoothed positions", () => {
    updateScene(handle, state, state, 0, false, 0);
    const a = rendered();
    updateScene(handle, state, state, 0, false, 0);
    expect(rendered()).toEqual(a);
  });
});
