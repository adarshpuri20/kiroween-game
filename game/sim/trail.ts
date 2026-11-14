// Woody_Trail: Woody's Position every 15th Tick (0.25 s) of the playing Screen, newest last.
// Pure. The trail is cleared by `resetPositions` (a fresh WoodyState), not here.
import type { Position } from "../../planner/types";
import type { GameConfig } from "../config";

/**
 * Returns the trail after one playing Tick. `phase` is the Beat phase of the Tick being
 * processed (it counts playing Ticks only); `pos` is Woody's Position after moving.
 * Appends on every `config.trail.everyTicks`-th Tick and keeps the last `config.trail.max`.
 */
export function recordTrail(
  trail: readonly Position[],
  pos: Position,
  phase: number,
  config: GameConfig,
): readonly Position[] {
  const { everyTicks, max } = config.trail;
  if (phase % everyTicks !== 0) return trail;
  const next = [...trail, pos];
  return next.length > max ? next.slice(next.length - max) : next;
}
