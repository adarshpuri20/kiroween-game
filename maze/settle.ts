// Settle stage: simplify, 12 m centroid merge and carriageway collapse, repeated to a fixed point.
// Pure and deterministic. Bugfix maze-dual-carriageway-and-wraps, design "Pipeline placement".
// Requirements 2.3, 2.4, 2.5, 2.10, 2.11.

import { collapseCarriageways, detectCarriagewayPairs } from './carriageway';
import type { GJunction, Graph } from './graph-types';
import { mergeJunctions } from './merge';
import { CLOSE_JUNCTION_MERGE_M } from './options';
import { simplify } from './simplify';
import type { GeneratorOptions } from './types';

/** Optional counters filled by `settleGraph` (for the GenerationReport). */
export type SettleStats = { junctionsMerged: number; carriagewayPairs: number };

/**
 * Repeats { simplify, close-junction centroid merge, carriageway collapse } until a round changes
 * nothing. Dead-end removal runs inside every `simplify`, so boundary stubs keep their exception
 * (`keepStart`) in each round.
 *
 * Termination: every change removes a Junction or a Corridor (simplify and merge reduce the counts;
 * a collapse replaces two corridors by one), so the loop is bounded by junctions + corridors + 1
 * rounds. The explicit bound is a safety net.
 */
export function settleGraph(
  graph: Graph,
  opts: GeneratorOptions,
  keepStart?: (start: GJunction) => boolean,
  stats?: SettleStats,
): Graph {
  let g = graph;
  const maxRounds = graph.junctions.size + graph.corridors.length + 1;
  for (let round = 0; round < maxRounds; round++) {
    const s = simplify(g, opts, keepStart);
    const simplified = s.junctions.size !== g.junctions.size || s.corridors.length !== g.corridors.length;
    const m = mergeJunctions(s, CLOSE_JUNCTION_MERGE_M, 'centroid');
    const pairCount = detectCarriagewayPairs(m.graph).length;
    const collapses = pairCount > 0;
    if (stats) {
      stats.junctionsMerged += s.junctions.size - m.graph.junctions.size;
      stats.carriagewayPairs += pairCount;
    }
    g = collapses ? collapseCarriageways(m.graph) : m.graph;
    if (!simplified && !m.changed && !collapses) break;
  }
  return g;
}
