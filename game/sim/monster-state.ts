// Per-monster Game_State: four monsters in MONSTER_ORDER. Plain JSON-serialisable data only.
import { MONSTER_ORDER, type MonsterName } from "../../planner/monster-types";
import type { Position, Traversal } from "../../planner/types";
import type { SimContext } from "./state";

export type MonsterState = {
  name: MonsterName;
  pos: Position;
  plan: readonly Traversal[]; // remaining steps; steps[0] is in progress
  last: Traversal | null; // last completed step, used by planFlee
  mode: "normal" | "frightened";
  charging: boolean; // Franky only
  denWait: number; // Ticks, 0 when not waiting
  released: boolean; // false while held by the Release_Clock or Den_Wait
  frightenOnRelease: boolean; // Power_Up taken during Den_Wait
  destKey: string | null; // key of the applied plan's destination, for Plan_Change
  intent: string; // last applied Intent ("" before the first plan)
  intentSeq: number; // +1 on each Plan_Change
};

export function startingMonster(name: MonsterName, ctx: SimContext): MonsterState {
  return {
    name,
    pos: { kind: "junction", junctionId: ctx.maze.den },
    plan: [],
    last: null,
    mode: "normal",
    charging: false,
    denWait: 0,
    released: false,
    frightenOnRelease: false,
    destKey: null,
    intent: "",
    intentSeq: 0,
  };
}

/** All four monsters held at the Den Junction, in MONSTER_ORDER. */
export function startingMonsters(ctx: SimContext): readonly MonsterState[] {
  return MONSTER_ORDER.map((name) => startingMonster(name, ctx));
}
