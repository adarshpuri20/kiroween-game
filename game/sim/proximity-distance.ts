// Path distance from Woody to the nearest active monster, and the tension it maps to. Pure and read-only on the sim
// state, with no three.js import, so the renderer (render3d/proximity-wiring.ts) and the audio adapter in the entry
// chunk share one source.
import { distancesFrom, seedsOf } from "../../planner/distances";
import type { MazeIndex } from "../../planner/maze-index";
import type { GameState } from "./state";

/** Path distance in metres at and beyond which the tension is 0. */
export const DEFAULT_MAX_DIST_M = 300;

/** Tension in [0, 1]: 0 at `maxDistM` or farther, 1 at distance 0, non-increasing in the distance. */
export function proximityTension(pathDistM: number, maxDistM: number = DEFAULT_MAX_DIST_M): number {
  if (!Number.isFinite(pathDistM) || !(maxDistM > 0)) return 0;
  const near = Math.max(0, 1 - Math.max(0, pathDistM) / maxDistM);
  return near ** 2;
}

/** Active means out of the den, released and not frightened. Den-held, unreleased and frightened monsters do not count. */
function isActive(m: GameState["monsters"][number]): boolean {
  return m.released && m.denWait === 0 && m.mode === "normal";
}

/**
 * Path distance in metres from Woody to the nearest active monster: one Dijkstra from Woody (planner/distances.ts),
 * then each monster's corridor seeds plus the same-corridor shortcut. Null when no monster is active or reachable.
 * Portals: distancesFrom counts wrap links (task 8.9), and the game's index includes them since task 8.11
 * (PORTALS_IN_GAME_PLANS in planner/maze-index.ts is true), so this distance includes portals.
 */
export function nearestActiveDistM(index: MazeIndex, state: GameState): number | null {
  const active = state.monsters.filter(isActive);
  if (active.length === 0) return null;
  const dist = distancesFrom(index, state.woody.pos);
  if (!dist.ok) return null;
  const w = state.woody.pos;
  let best = Infinity;
  for (const m of active) {
    if (w.kind === "corridor" && m.pos.kind === "corridor" && w.corridorId === m.pos.corridorId) {
      best = Math.min(best, Math.abs(w.distance - m.pos.distance) * 1000);
    }
    const seeds = seedsOf(index, m.pos);
    if (!seeds.ok) continue;
    for (const s of seeds.value) best = Math.min(best, s.costMm + (dist.value.get(s.junctionId) ?? Infinity));
  }
  return Number.isFinite(best) ? best / 1000 : null;
}
