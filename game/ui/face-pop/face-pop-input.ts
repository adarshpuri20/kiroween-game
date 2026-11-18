// Face pop input adapter (pure, read-only on the sim). Turns Game_State into the per-monster numbers that
// `selectFaceCards` needs. No clock, no randomness, nothing is written back to the state.
import { distancesFrom, seedsOf } from "../../../planner/distances";
import type { MazeIndex } from "../../../planner/maze-index";
import { positionToXY } from "../../../planner/maze-index";
import type { MonsterName } from "../../../planner/monster-types";
import type { MonsterState } from "../../sim/monster-state";
import type { GameState } from "../../sim/state";

/**
 * One "cell" is one treat spacing of the maze generator (12 m, `treatSpacing` in maze/options.ts), the maze's own
 * unit of walking distance. Proposal, Forest to confirm together with FACE_POP_NEAR_CELLS.
 */
export const FACE_POP_CELL_M = 12;

export type FaceMonsterInput = {
  index: number; // position in MONSTER_ORDER; the deterministic tie-break
  name: MonsterName;
  inDen: boolean;
  frightened: boolean;
  /** Distance from Woody in cells: path distance, or grid distance when no path is known. */
  distCells: number;
};

/** In the den: held by the Release_Clock or in Den_Wait. Such a monster never gets a card. */
export function isInDen(m: MonsterState): boolean {
  return !m.released || m.denWait > 0;
}

function gridDistM(index: MazeIndex, state: GameState, m: MonsterState): number {
  const a = positionToXY(index, state.woody.pos);
  const b = positionToXY(index, m.pos);
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/**
 * Path distance in metres from Woody to each monster (one Dijkstra from Woody, then each monster's corridor
 * seeds plus the same-corridor shortcut, as `nearestActiveDistM` does), falling back to the straight grid
 * distance when a monster is unreachable or a position is unknown.
 */
export function monsterDistancesM(index: MazeIndex, state: GameState): number[] {
  const dist = distancesFrom(index, state.woody.pos);
  const w = state.woody.pos;
  return state.monsters.map((m) => {
    let best = Infinity;
    if (dist.ok) {
      if (w.kind === "corridor" && m.pos.kind === "corridor" && w.corridorId === m.pos.corridorId) {
        best = Math.abs(w.distance - m.pos.distance) * 1000;
      }
      const seeds = seedsOf(index, m.pos);
      if (seeds.ok) {
        for (const s of seeds.value) best = Math.min(best, s.costMm + (dist.value.get(s.junctionId) ?? Infinity));
      }
    }
    return Number.isFinite(best) ? best / 1000 : gridDistM(index, state, m);
  });
}

/** The per-monster inputs of `selectFaceCards`. */
export function faceMonsterInputs(state: GameState, distM: readonly number[]): FaceMonsterInput[] {
  return state.monsters.map((m, i) => ({
    index: i,
    name: m.name,
    inDen: isInDen(m),
    frightened: m.mode === "frightened",
    distCells: (distM[i] ?? Infinity) / FACE_POP_CELL_M,
  }));
}

/**
 * The catching monster during the death beat: the nearest monster that is out of the den and not frightened
 * (positions are frozen for the beat, so this is stable). Lowest index on a tie. Null outside the death beat.
 */
export function catcherIndex(state: GameState, distM: readonly number[]): number | null {
  if (state.screen !== "deathBeat") return null;
  let best: number | null = null;
  let bestD = Infinity;
  state.monsters.forEach((m, i) => {
    if (isInDen(m) || m.mode === "frightened") return;
    const d = distM[i] ?? Infinity;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  });
  return best;
}
