// Bbox clipping: cut kept ways into segments of nodes that lie inside the Bbox.
// Pure: never mutates its inputs, no randomness, no I/O.

import type { Bbox, OsmNode, OsmWay } from './types';

export type WaySegment = { wayId: number; nodeIds: number[] }; // all nodes inside, at least 2

function isInside(node: OsmNode | undefined, bbox: Bbox): boolean {
  if (node === undefined) return false;
  const { lat, lon } = node;
  if (typeof lat !== 'number' || typeof lon !== 'number') return false;
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return false;
  return lat >= bbox.south && lat <= bbox.north && lon >= bbox.west && lon <= bbox.east;
}

/**
 * Splits each kept way into runs of consecutive inside nodes. Consecutive identical
 * IDs in a run collapse to one; runs with fewer than 2 nodes are dropped. No node is
 * interpolated at the Bbox edge. Segments follow the order of `kept`, then run order.
 */
export function clipWays(
  kept: readonly OsmWay[],
  nodes: readonly OsmNode[],
  bbox: Bbox,
): WaySegment[] {
  const nodeMap = new Map<number, OsmNode>();
  for (const node of nodes) {
    if (!nodeMap.has(node.id)) nodeMap.set(node.id, node); // first occurrence wins
  }

  const segments: WaySegment[] = [];
  for (const way of kept) {
    let run: number[] = [];
    const flush = (): void => {
      if (run.length >= 2) segments.push({ wayId: way.id, nodeIds: run });
      run = [];
    };
    for (const id of way.nodes) {
      if (!isInside(nodeMap.get(id), bbox)) {
        flush();
        continue;
      }
      if (run.length > 0 && run[run.length - 1] === id) continue; // collapse repeats
      run.push(id);
    }
    flush();
  }
  return segments;
}
