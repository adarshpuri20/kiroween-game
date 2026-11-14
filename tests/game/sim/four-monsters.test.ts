// monster-agents task 4.6: a full scripted round with all four monsters.
// Requirements 9.10, 18.12.
import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG } from "../../../game/config";
import { createRound, type GameState, type SimContext } from "../../../game/sim/state";
import { step } from "../../../game/sim/step";
import type { Corridor, Maze } from "../../../maze/types";
import { buildMazeIndex } from "../../../planner/maze-index";
import { runSim } from "../../support/sim-run";

function corridor(id: string, from: number, to: number, x0: number, x1: number): Corridor {
  return { id, from, to, length: x1 - x0, polyline: [[x0, 0], [x1, 0]] };
}

// J1 -A(1000)- J2 -B(1000)- J3 -C(1000)- J4. Woody starts at J1, the Den is J4, a Power_Up sits at J3.
const maze: Maze = {
  generatorVersion: "test",
  attribution: "test",
  neighbourhoodId: "four-monsters",
  seed: 0,
  bbox: { south: 0, west: 0, north: 1, east: 1 },
  origin: { lat: 0, lon: 0 },
  junctions: [
    { id: 1, x: 0, y: 0 },
    { id: 2, x: 1000, y: 0 },
    { id: 3, x: 2000, y: 0 },
    { id: 4, x: 3000, y: 0 },
  ],
  corridors: [corridor("A", 1, 2, 0, 1000), corridor("B", 2, 3, 1000, 2000), corridor("C", 3, 4, 2000, 3000)],
  treats: [
    { corridorId: "A", distance: 500 },
    { corridorId: "C", distance: 500 },
  ],
  powerUps: [{ junctionId: 3 }],
  puppyStart: 1,
  den: 4,
};
const ctx: SimContext = { maze, index: buildMazeIndex(maze), config: DEFAULT_CONFIG };

describe("a full scripted round with all four monsters", () => {
  it("releases all four, catches each once while frightened, and clears the stage", () => {
    // 1. Real Ticks: countdown, Grace and three Release_Intervals with Woody idle at the start.
    const warmup = 180 + 120 + 3 * 120 + 5;
    let s: GameState = runSim(ctx, createRound(ctx, 0), warmup).final;
    expect(s.screen).toBe("playing");
    expect(s.lives).toBe(3);
    expect(s.monsters.every((m) => m.released)).toBe(true);

    // 2. Script: Woody 0.5 m before the Power_Up, the monsters well away on Corridor A.
    s = {
      ...s,
      woody: {
        pos: { kind: "corridor", corridorId: "B", distance: 999.5 },
        dir: 1,
        heading: { x: 1, y: 0 },
        arrivedBy: null,
        trail: [],
      },
      monsters: s.monsters.map((m) => ({
        ...m,
        pos: { kind: "corridor", corridorId: "A", distance: 100 },
        plan: [],
        last: null,
      })),
      treatsEaten: [true, false],
      treatsLeft: 1,
      input: null,
    };
    const taken = step(s, ctx, []);
    s = taken.state;
    expect(s.powerUpsTaken).toEqual([true]);
    expect(s.score).toBe(50);
    expect(s.monsters.every((m) => m.mode === "frightened")).toBe(true);
    expect(s.timers.frightened).toBeGreaterThan(0);

    // 3. Catch each monster once, in turn, by placing it on Woody.
    const values = [200, 400, 800, 1600];
    const names = ["wolfy", "drac", "mummie", "franky"];
    values.forEach((value, i) => {
      const before = s;
      s = {
        ...s,
        monsters: s.monsters.map((m, k) => (k === i ? { ...m, pos: s.woody.pos, plan: [], last: null } : m)),
      };
      const r = step(s, ctx, []);
      expect(r.effects).toContainEqual({ kind: "catch", monster: names[i], value });
      expect(r.state.score).toBe(before.score + value);
      expect(r.state.lives).toBe(3);
      expect(r.state.screen).toBe("playing");
      const caught = r.state.monsters[i]!;
      expect(caught.released).toBe(false);
      expect(caught.denWait).toBeGreaterThan(0);
      expect(caught.pos).toEqual({ kind: "junction", junctionId: 4 });
      // Monsters caught earlier are still in the Den.
      r.state.monsters.slice(0, i).forEach((m) => expect(m.released).toBe(false));
      s = r.state;
    });

    // 4. Woody eats the last Treat and the stage is cleared.
    s = {
      ...s,
      woody: {
        pos: { kind: "corridor", corridorId: "C", distance: 499.6 },
        dir: 1,
        heading: { x: 1, y: 0 },
        arrivedBy: null,
        trail: [],
      },
    };
    const cleared = step(s, ctx, []);
    expect(cleared.state.screen).toBe("stageCleared");
    expect(cleared.state.treatsLeft).toBe(0);
    expect(cleared.state.lives).toBe(3);
    expect(cleared.state.score).toBe(50 + 200 + 400 + 800 + 1600 + 10);
  });
});
