// The actorsOut probe placement: five distinct, separated junctions, deterministic, never the den or the start.
import { describe, expect, it } from "vitest";
import { actorsOutState } from "../../../../game/render3d/frame-check/actors-out";
import { pickActorJunctions } from "../../../../game/render3d/frame-check/actor-spots";
import { createRound } from "../../../../game/sim/state";
import { buildMazeIndex } from "../../../../planner/maze-index";
import { DEFAULT_CONFIG } from "../../../../game/config";
import { gaslampAvailable, gaslampMaze, gaslampName } from "../../../support/gaslamp";

describe("pickActorJunctions", () => {
  it.skipIf(!gaslampAvailable)(gaslampName("gives five distinct junctions, apart, without den or start, repeatably"), () => {
    const maze = gaslampMaze!;
    const ids = pickActorJunctions(maze);
    expect(ids).toHaveLength(5);
    expect(new Set(ids).size).toBe(5);
    expect(ids).not.toContain(maze.den);
    expect(ids).not.toContain(maze.puppyStart);
    expect(pickActorJunctions(maze)).toEqual(ids);
    const at = ids.map((id) => maze.junctions.find((j) => j.id === id)!);
    for (let i = 0; i < at.length; i++) {
      for (let j = i + 1; j < at.length; j++) expect(Math.hypot(at[i]!.x - at[j]!.x, at[i]!.y - at[j]!.y)).toBeGreaterThan(60);
    }
  });

  it.skipIf(!gaslampAvailable)(gaslampName("actorsOutState moves every Actor out of the den and leaves the input state alone"), () => {
    const maze = gaslampMaze!;
    const ctx = { maze, index: buildMazeIndex(maze), config: DEFAULT_CONFIG };
    const real = createRound(ctx, 0);
    const before = JSON.stringify(real);
    const out = actorsOutState(real, pickActorJunctions(maze));
    expect(JSON.stringify(real)).toBe(before);
    for (const m of out.monsters) {
      expect(m.denWait).toBe(0);
      expect(m.pos).not.toEqual({ kind: "junction", junctionId: maze.den });
    }
    expect(out.timers.frightened).toBe(0);
  });
});
