// Dead-end removal, one pass on a snapshot (Requirements 6.1, 6.2, 4.3).
// Pure: never mutates its input, no randomness, iteration in ascending Junction_ID.

import { junctionDegrees, type GJunction, type Graph } from './graph-types';

export type DeadEndResult = { graph: Graph; changed: boolean };

/**
 * Walks from every Degree-1 Junction (ascending ID) through Degree-2 Junctions to the
 * first Junction of Degree 3 or more. A walk whose length in integer millimetres is strictly
 * less than `round(deadEndThresholdMetres * 1000)` is removed: its Corridors and its
 * Degree-1 and Degree-2 Junctions. The Junction of Degree 3 or more stays.
 * A walk that ends at another Degree-1 Junction (isolated path) is left alone.
 * All decisions use the input snapshot, so processing order does not matter.
 * Optional `keepStart`: a walk whose Degree-1 start satisfies it is never removed (boundary
 * stubs that become wrap portals). Without it the function is exactly the old one.
 */
export function removeDeadEnds(
  graph: Graph,
  deadEndThresholdMetres: number,
  keepStart?: (start: GJunction) => boolean,
): DeadEndResult {
  const thresholdMm = Math.round(deadEndThresholdMetres * 1000);
  const degrees = junctionDegrees(graph);

  // Corridor indices incident to each Junction, in corridor order.
  const incident = new Map<number, number[]>();
  graph.corridors.forEach((c, i) => {
    for (const end of c.a === c.b ? [c.a] : [c.a, c.b]) {
      const list = incident.get(end);
      if (list) list.push(i);
      else incident.set(end, [i]);
    }
  });

  const removeCorridors = new Set<number>();
  const removeJunctions = new Set<number>();

  const startIds = [...graph.junctions.keys()]
    .filter((id) => degrees.get(id) === 1)
    .sort((p, q) => p - q);

  for (const start of startIds) {
    // A walk whose start satisfies keepStart is kept whole, whatever its length.
    if (keepStart !== undefined && keepStart(graph.junctions.get(start)!)) continue;
    const walkCorridors: number[] = [];
    const walkJunctions: number[] = [start];
    const seen = new Set<number>();
    let lengthMm = 0;
    let current = start;
    let corridorIndex = incident.get(start)?.[0];
    let anchored = false;

    while (corridorIndex !== undefined && !seen.has(corridorIndex)) {
      seen.add(corridorIndex);
      const c = graph.corridors[corridorIndex]!;
      walkCorridors.push(corridorIndex);
      lengthMm += c.lengthMm;
      const next = c.a === current ? c.b : c.a;
      const nextDegree = degrees.get(next) ?? 0;
      if (nextDegree >= 3) {
        anchored = true;
        break;
      }
      if (nextDegree !== 2) break; // Degree 1: isolated path, or a malformed graph
      walkJunctions.push(next);
      current = next;
      corridorIndex = incident.get(next)?.find((i) => i !== corridorIndex);
    }

    if (anchored && lengthMm < thresholdMm) {
      for (const i of walkCorridors) removeCorridors.add(i);
      for (const id of walkJunctions) removeJunctions.add(id);
    }
  }

  if (removeCorridors.size === 0 && removeJunctions.size === 0) {
    return { graph, changed: false };
  }

  const junctions = new Map<number, { id: number; x: number; y: number }>();
  for (const [id, j] of graph.junctions) {
    if (!removeJunctions.has(id)) junctions.set(id, { ...j });
  }
  const corridors = graph.corridors.filter((_, i) => !removeCorridors.has(i));
  return { graph: { junctions, corridors }, changed: true };
}
