// Test helpers for the four-monster Game_State.
import { MONSTER_ORDER, type WorldSnapshot } from "../../planner/monster-types";
import { monsterView } from "../../game/sim/snapshot";
import type { Position } from "../../planner/types";
import type { MonsterState } from "../../game/sim/monster-state";
import type { GameState } from "../../game/sim/state";

/** Four held monsters at one Position, in MONSTER_ORDER. */
export function heldMonsters(pos: Position = { kind: "junction", junctionId: 0 }): readonly MonsterState[] {
  return MONSTER_ORDER.map((name) => ({
    name,
    pos,
    plan: [],
    last: null,
    mode: "normal" as const,
    charging: false,
    denWait: 0,
    released: false,
    frightenOnRelease: false,
    destKey: null,
    intent: "",
    intentSeq: 0,
  }));
}

/** A World_Snapshot with Woody at `woody`, an empty trail and the given monsters (default: four held at J1). */
export function worldAt(
  woody: Position,
  config: { seed: number; planner: WorldSnapshot["params"] },
  monsters: readonly MonsterState[] = heldMonsters({ kind: "junction", junctionId: 1 }),
): WorldSnapshot {
  return {
    neighbourhoodId: "test",
    seed: config.seed,
    beatIndex: 0,
    woody: { pos: woody, dir: 1, heading: { x: 0, y: 0 } },
    trail: [],
    monsters: monsters.map(monsterView),
    params: config.planner,
  };
}

/** Replaces monster 0 (the only moving monster until task 4.4) with `over` applied. */
export function withMonster0(state: GameState, over: Partial<MonsterState>): GameState {
  return { ...state, monsters: state.monsters.map((m, i) => (i === 0 ? { ...m, ...over } : m)) };
}
