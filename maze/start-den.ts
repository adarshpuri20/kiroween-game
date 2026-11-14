// Puppy_Start and Den selection (Requirement 10.1 to 10.4). Pure and deterministic.

import type { Graph } from './graph-types.js';
import { shortestPathsMm } from './shortest-paths.js';

export type StartDen = {
  puppyStart: number;
  den: number;
  /** Shortest Path_Length in mm from `puppyStart` to every reachable Junction. */
  distFromStartMm: Map<number, number>;
};

/**
 * Puppy_Start: the Junction minimising x*x + y*y in integer centimetres (ties to smallest ID).
 * Den: the Junction other than Puppy_Start with the greatest Path_Length from it
 * (ties to smallest ID). Unreachable Junctions are ignored.
 * Returns null when no Den exists (fewer than 2 Junctions, or none reachable).
 */
export function chooseStartAndDen(graph: Graph): StartDen | null {
  let puppyStart: number | undefined;
  let bestSq = 0;
  for (const j of graph.junctions.values()) {
    const cx = Math.round(j.x * 100);
    const cy = Math.round(j.y * 100);
    const sq = cx * cx + cy * cy;
    if (puppyStart === undefined || sq < bestSq || (sq === bestSq && j.id < puppyStart)) {
      puppyStart = j.id;
      bestSq = sq;
    }
  }
  if (puppyStart === undefined) return null;

  const distFromStartMm = shortestPathsMm(graph, puppyStart);
  let den: number | undefined;
  let bestMm = -1;
  for (const [id, d] of distFromStartMm) {
    if (id === puppyStart) continue;
    if (d > bestMm || (d === bestMm && id < (den as number))) {
      den = id;
      bestMm = d;
    }
  }
  if (den === undefined) return null;
  return { puppyStart, den, distFromStartMm };
}
