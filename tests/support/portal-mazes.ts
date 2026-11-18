// Hand-built graphs for portal pairing tests (task 8.2). Positions derive from the Bbox half extents.
import type { GCorridor, GJunction, Graph } from '../../maze/graph-types';
import { halfExtents } from '../../maze/portals';
import type { Bbox } from '../../maze/types';

/** About 600 m by 600 m, centred near the equator so the projection is simple. */
export const PORTAL_BBOX: Bbox = { south: -0.0027, west: -0.0027, north: 0.0027, east: 0.0027 };

export type PortalFixture = {
  graph: Graph;
  bbox: Bbox;
  /** Junction ids that must pair, as [lower, higher]. */
  pairs: [number, number][];
  /** Boundary candidates that stay unpaired. */
  unpaired: number[];
};

function build(junctions: GJunction[], edges: [number, number][]): Graph {
  const byId = new Map(junctions.map((j) => [j.id, j]));
  const corridors: GCorridor[] = edges.map(([a, b]) => {
    const p = byId.get(a)!;
    const q = byId.get(b)!;
    return {
      a,
      b,
      vertices: [{ x: p.x, y: p.y }, { x: q.x, y: q.y }],
      lengthMm: Math.round(Math.hypot(p.x - q.x, p.y - q.y) * 1000),
    };
  });
  return { junctions: byId, corridors };
}

/** Grid maze with one west stub (10) and one east stub (11): one pair. */
export function gridWithWestEastStubs(): PortalFixture {
  const { halfW } = halfExtents(PORTAL_BBOX);
  const graph = build(
    [
      { id: 1, x: -50, y: -50 },
      { id: 2, x: 50, y: -50 },
      { id: 3, x: 50, y: 50 },
      { id: 4, x: -50, y: 50 },
      { id: 10, x: -halfW + 5, y: -50 },
      { id: 11, x: halfW - 5, y: -40 },
    ],
    [[1, 2], [2, 3], [3, 4], [4, 1], [10, 1], [11, 2]],
  );
  return { graph, bbox: PORTAL_BBOX, pairs: [[10, 11]], unpaired: [] };
}

/** Cross-shaped maze with both axes: two pairs and one unpaired north stub. */
export function crossWithBothAxes(): PortalFixture {
  const { halfW, halfH } = halfExtents(PORTAL_BBOX);
  const graph = build(
    [
      { id: 1, x: 0, y: 0 },
      { id: 20, x: -halfW + 5, y: 0 },
      { id: 21, x: halfW - 5, y: 20 },
      { id: 22, x: 0, y: -halfH + 5 },
      { id: 23, x: 30, y: halfH - 5 },
      { id: 24, x: halfW * 0.9, y: halfH - 5 },
    ],
    [[1, 20], [1, 21], [1, 22], [1, 23], [1, 24]],
  );
  return { graph, bbox: PORTAL_BBOX, pairs: [[20, 21], [22, 23]], unpaired: [24] };
}
