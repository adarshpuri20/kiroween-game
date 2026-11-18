// Simplification fixed point: dead-end removal, merging and dissolving until nothing changes.
// Pure and deterministic. Requirement 6.7.

import { dissolve } from './dissolve';
import { removeDeadEnds } from './dead-ends';
import type { GJunction, Graph } from './graph-types';
import { mergeJunctions } from './merge';
import type { GeneratorOptions } from './types';

/**
 * Applies removeDeadEnds, mergeJunctions and dissolve in that order, repeatedly, until a full
 * round changes nothing.
 *
 * Termination: every pass that reports `changed` strictly reduces Junction count plus Corridor
 * count (dead ends remove at least one Corridor, merging removes a Junction or a self-loop,
 * dissolving removes a Junction). The loop is therefore bounded by that initial sum plus one
 * round; the explicit bound below is only a safety net and is never reached.
 */
export function simplify(
  graph: Graph,
  opts: GeneratorOptions,
  keepStart?: (start: GJunction) => boolean,
): Graph {
  let g = graph;
  const maxRounds = graph.junctions.size + graph.corridors.length + 1;
  for (let round = 0; round < maxRounds; round++) {
    const r1 = removeDeadEnds(g, opts.deadEndThreshold, keepStart);
    const r2 = mergeJunctions(r1.graph, opts.mergeDistance);
    const r3 = dissolve(r2.graph);
    g = r3.graph;
    if (!r1.changed && !r2.changed && !r3.changed) break;
  }
  return g;
}
