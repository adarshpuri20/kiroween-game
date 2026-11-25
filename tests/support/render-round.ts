// Scripted Game_State pairs for the render3d determinism, allocation and console tests (task 7.2).
// Test edge only. Pure: the same parameters always give the same states.
import { DEFAULT_CONFIG } from "../../game/config";
import { createRound, type GameState } from "../../game/sim/state";
import type { Maze } from "../../maze/types";
import { buildMazeIndex } from "../../planner/maze-index";

export type RoundParams = {
  corridor: number;
  /** Distance of Woody and of each monster before and after the tick, as fractions of the corridor length. */
  from: number;
  to: number;
  tick: number;
  /** Every `eatMod`-th treat is eaten. */
  eatMod: number;
  frightened: number;
  powerUpFlags: readonly boolean[];
  resetEpoch: number;
};

export function roundStates(maze: Maze, p: RoundParams): { prev: GameState; state: GameState } {
  const base = createRound({ maze, index: buildMazeIndex(maze), config: DEFAULT_CONFIG }, 0);
  const c = maze.corridors[p.corridor % maze.corridors.length]!;
  const at = (fraction: number) => ({ kind: "corridor" as const, corridorId: c.id, distance: fraction * c.length });
  const eaten = base.treatsEaten.map((_, i) => i % p.eatMod === 0);
  const taken = base.powerUpsTaken.map((_, i) => p.powerUpFlags[i % Math.max(p.powerUpFlags.length, 1)] === true);
  const prev: GameState = {
    ...base,
    resetEpoch: p.resetEpoch,
    woody: { ...base.woody, pos: at(p.from) },
    monsters: base.monsters.map((m, i) => ({ ...m, released: true, pos: at(Math.min(1, p.from + 0.05 * i)) })),
  };
  const state: GameState = {
    ...prev,
    tick: p.tick,
    treatsEaten: eaten,
    treatsLeft: eaten.filter((e) => !e).length,
    powerUpsTaken: taken,
    timers: { ...prev.timers, frightened: p.frightened },
    woody: { ...prev.woody, pos: at(p.to), heading: { x: 1, y: 0 } },
    monsters: prev.monsters.map((m, i) => ({ ...m, released: true, pos: at(Math.min(1, p.to + 0.05 * i)) })),
  };
  return { prev, state };
}

/** A fixed list of parameters that walks a round: moving, power-up, eating, a reset. */
export function scriptedRound(): RoundParams[] {
  const out: RoundParams[] = [];
  for (let k = 0; k < 40; k++) {
    out.push({
      corridor: k % 7, from: (k % 10) / 10, to: ((k % 10) + 1) / 10, tick: 30 * k, eatMod: 2 + (k % 5),
      frightened: k >= 10 && k < 25 ? 240 - 10 * (k - 10) : 0,
      powerUpFlags: [k > 12, k > 20, false, k > 30], resetEpoch: k >= 35 ? 1 : 0,
    });
  }
  return out;
}
