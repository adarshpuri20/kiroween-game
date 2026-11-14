// World_Snapshot of a Game_State for the planner. Pure; the Simulation never plans by itself.
import type { MonsterView, WorldSnapshot } from "../../planner/monster-types";
import type { MonsterState } from "./monster-state";
import type { GameState, SimContext } from "./state";

export function monsterView(m: MonsterState): MonsterView {
  return { name: m.name, pos: m.pos, mode: m.mode, charging: m.charging, last: m.last, released: m.released };
}

export function buildSnapshot(state: GameState, ctx: SimContext): WorldSnapshot {
  return {
    neighbourhoodId: ctx.maze.neighbourhoodId,
    seed: ctx.config.seed,
    beatIndex: state.beat.index,
    woody: { pos: state.woody.pos, dir: state.woody.dir, heading: state.woody.heading },
    trail: state.woody.trail,
    monsters: state.monsters.map(monsterView),
    params: ctx.config.planner,
  };
}
