// Power-up placement: greedy farthest-point selection over integer-mm path lengths.
// Pure and deterministic: no I/O, no randomness.

import { shortestPathsMm, type PathGraph } from './shortest-paths';
import type { PowerUp } from './types';

/**
 * Choose up to `powerUpCount` Power-Ups on Junctions.
 *
 * Candidates are all Junctions except `puppyStart`, `den` and the optional `extraExclude`
 * (portal ends; Requirement 29). Distances are still measured as before. At each step the candidate
 * maximising the minimum Path_Length (integer mm) to the Puppy_Start, the Den and the
 * already-chosen Power-Ups is picked; ties go to the smallest Junction_ID. Shortest paths
 * are computed once per source. A source that cannot reach a candidate contributes no
 * constraint for it (a candidate unreachable from every source counts as infinitely far).
 *
 * Never throws. The caller guarantees at least `powerUpCount + 2` Junctions; if candidates
 * run out anyway (or `powerUpCount` is not a positive integer) fewer Power-Ups are
 * returned. The result is sorted by Junction_ID ascending.
 */
export function placePowerUps(
  graph: PathGraph,
  puppyStart: number,
  den: number,
  powerUpCount: number,
  extraExclude?: ReadonlySet<number>,
): PowerUp[] {
  const remaining: number[] = [];
  for (const id of graph.junctions.keys()) {
    if (id !== puppyStart && id !== den && !(extraExclude?.has(id) ?? false)) remaining.push(id);
  }
  remaining.sort((p, q) => p - q);

  const minDist = new Map<number, number>();
  for (const id of remaining) minDist.set(id, Number.POSITIVE_INFINITY);

  const fold = (source: number): void => {
    const d = shortestPathsMm(graph, source);
    for (const id of remaining) {
      const v = d.get(id);
      if (v !== undefined && v < minDist.get(id)!) minDist.set(id, v);
    }
  };
  fold(puppyStart);
  fold(den);

  const chosen: number[] = [];
  const target = Number.isFinite(powerUpCount) ? Math.floor(powerUpCount) : 0;
  while (chosen.length < target && remaining.length > 0) {
    // `remaining` is ascending, so a strict `>` keeps the smallest ID on ties.
    let bestIdx = 0;
    let bestDist = minDist.get(remaining[0]!)!;
    for (let i = 1; i < remaining.length; i++) {
      const v = minDist.get(remaining[i]!)!;
      if (v > bestDist) {
        bestDist = v;
        bestIdx = i;
      }
    }
    const pick = remaining[bestIdx]!;
    remaining.splice(bestIdx, 1);
    chosen.push(pick);
    if (chosen.length < target && remaining.length > 0) fold(pick);
  }

  chosen.sort((p, q) => p - q);
  return chosen.map((junctionId) => ({ junctionId }));
}
