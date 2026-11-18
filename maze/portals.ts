// Wrap-portal detection: which junctions sit at the playable map edge (Requirements 27.1, 28.1).
// Pure and deterministic. Map-agnostic: it reads only the Bbox and junction positions.
// Detection (boundary candidates) and pairing (findPortals, Requirements 28.2, 28.3).

import { junctionDegrees } from './graph-types';
import type { Graph } from './graph-types';
import { makeProjection } from './projection';
import type { Bbox, Portal, PortalSide } from './types';

/** A degree-1 junction within this many metres of the Bbox edge is a boundary candidate. */
export const BOUNDARY_TOLERANCE_M = 25;
/** Largest difference in position along the edge, as a share of the edge length. */
export const PORTAL_MAX_OFFSET = 0.25;
/** Pair ends must be at least this far apart (metres, straight line). */
export const PORTAL_MIN_SEPARATION_M = 60;

export type EdgeSide = PortalSide;

export type EdgeInfo = {
  /** Distance in metres to the nearest Bbox edge (can be negative outside the Bbox). */
  distance: number;
  /** Nearest side; ties resolve in the order north, east, south, west. */
  side: EdgeSide;
  /** Position along that edge in [0, 1]: west to east on north/south, south to north on east/west. */
  u: number;
};

/** Half extents in metres of the Local_Plane rectangle of the Bbox. */
export function halfExtents(bbox: Bbox): { halfW: number; halfH: number } {
  const p = makeProjection(bbox).project(bbox.north, bbox.east);
  return { halfW: p.x, halfH: p.y };
}

/** Nearest edge, distance and position along it for a point in the Local_Plane. */
export function edgeInfo(
  halfW: number,
  halfH: number,
  pt: { x: number; y: number },
): EdgeInfo {
  const candidates: [EdgeSide, number][] = [
    ['north', halfH - pt.y],
    ['east', halfW - pt.x],
    ['south', halfH + pt.y],
    ['west', halfW + pt.x],
  ];
  let best = candidates[0]!;
  for (const c of candidates) if (c[1] < best[1]) best = c; // strict: first in order wins ties
  const [side, distance] = best;
  const raw =
    side === 'north' || side === 'south' ? (pt.x + halfW) / (2 * halfW) : (pt.y + halfH) / (2 * halfH);
  const u = Math.min(1, Math.max(0, raw));
  return { distance, side, u };
}

/** True when the point is within `BOUNDARY_TOLERANCE_M` of the nearest Bbox edge. */
export function isBoundary(halfW: number, halfH: number, pt: { x: number; y: number }): boolean {
  return edgeInfo(halfW, halfH, pt).distance <= BOUNDARY_TOLERANCE_M;
}

type Candidate = { id: number; x: number; y: number; side: EdgeSide; u: number };
type Pair = { cost: number; lo: Candidate; hi: Candidate };

/**
 * Pairs boundary stubs on opposite edges (west-east, south-north) into wrap links.
 * Candidates: degree-1 boundary junctions not in `exclude`. Pairs within PORTAL_MAX_OFFSET along
 * the edge and PORTAL_MIN_SEPARATION_M apart are accepted greedily by (cost, lower id, higher id).
 * The sort key is total, so the result does not depend on input order. Empty list when none.
 */
export function findPortals(graph: Graph, bbox: Bbox, exclude: ReadonlySet<number>): Portal[] {
  const { halfW, halfH } = halfExtents(bbox);
  const degrees = junctionDegrees(graph);
  const cands: Candidate[] = [];
  for (const j of graph.junctions.values()) {
    if (degrees.get(j.id) !== 1 || exclude.has(j.id)) continue;
    const e = edgeInfo(halfW, halfH, j);
    if (e.distance <= BOUNDARY_TOLERANCE_M) cands.push({ id: j.id, x: j.x, y: j.y, side: e.side, u: e.u });
  }
  const axes: [EdgeSide, EdgeSide][] = [['west', 'east'], ['south', 'north']];
  const pairs: Pair[] = [];
  for (const [s1, s2] of axes) {
    for (const a of cands) {
      if (a.side !== s1) continue;
      for (const b of cands) {
        if (b.side !== s2) continue;
        const du = Math.abs(a.u - b.u);
        if (du > PORTAL_MAX_OFFSET || Math.hypot(a.x - b.x, a.y - b.y) < PORTAL_MIN_SEPARATION_M) continue;
        const [lo, hi] = a.id < b.id ? [a, b] : [b, a];
        pairs.push({ cost: Math.round(du * 1e6), lo, hi });
      }
    }
  }
  pairs.sort((p, q) => p.cost - q.cost || p.lo.id - q.lo.id || p.hi.id - q.hi.id);
  const used = new Set<number>();
  const out: Portal[] = [];
  for (const p of pairs) {
    if (used.has(p.lo.id) || used.has(p.hi.id)) continue;
    used.add(p.lo.id);
    used.add(p.hi.id);
    out.push({ from: p.lo.id, to: p.hi.id, fromSide: p.lo.side, toSide: p.hi.side });
  }
  return out.sort((p, q) => p.from - q.from);
}

/** Predicate for `removeDeadEnds`: is this junction a boundary candidate for the given Bbox? */
export function boundaryPredicate(bbox: Bbox): (pt: { x: number; y: number }) => boolean {
  const { halfW, halfH } = halfExtents(bbox);
  return (pt) => isBoundary(halfW, halfH, pt);
}
