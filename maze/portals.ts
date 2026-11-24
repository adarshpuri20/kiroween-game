// Wrap-portal detection: which junctions sit at the playable map edge (Requirements 27.1, 28.1).
// Pure and deterministic. Map-agnostic: it reads only the Bbox and junction positions.
// Detection (boundary candidates) and pairing (findPortals, Requirements 28.2, 28.3).

import { junctionDegrees } from './graph-types';
import type { Graph } from './graph-types';
import { makeProjection } from './projection';
import type { Bbox, EndCap, Portal, PortalSide } from './types';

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

/** An Edge_End that could not be paired: it gets a barrier instead of a wrap. */
export type { EndCap };

const OPPOSITE: Record<EdgeSide, EdgeSide> = { north: 'south', south: 'north', east: 'west', west: 'east' };

/** Straight distance in integer centimetres, squared (exact, no float ordering issues). */
function distSqCm(a: Candidate, b: Candidate): number {
  const dx = Math.round((a.x - b.x) * 100);
  const dy = Math.round((a.y - b.y) * 100);
  return dx * dx + dy * dy;
}

const MIN_SEP_SQ_CM = (PORTAL_MIN_SEPARATION_M * 100) ** 2;

/** Greedy take over pairs sorted by (cost, lower id, higher id). Marks used ids and appends links. */
function takeGreedy(pairs: Pair[], used: Set<number>, out: Portal[]): void {
  pairs.sort((p, q) => p.cost - q.cost || p.lo.id - q.lo.id || p.hi.id - q.hi.id);
  for (const p of pairs) {
    if (used.has(p.lo.id) || used.has(p.hi.id)) continue;
    used.add(p.lo.id);
    used.add(p.hi.id);
    out.push({ from: p.lo.id, to: p.hi.id, fromSide: p.lo.side, toSide: p.hi.side });
  }
}

function orderPair(a: Candidate, b: Candidate, cost: number): Pair {
  return a.id < b.id ? { cost, lo: a, hi: b } : { cost, lo: b, hi: a };
}

/**
 * Pairs boundary stubs into wrap links and caps the rest (Requirements 2.6 to 2.9).
 * Candidates: degree-1 junctions within BOUNDARY_TOLERANCE_M of the Bbox edge, not in `exclude`.
 * Phase 1 pairs opposite sides (west-east, south-north), no offset limit, cost round(|du| * 1e6).
 * Phase 2 pairs unused candidates on different sides, cost squared distance in integer cm.
 * Every pair is at least PORTAL_MIN_SEPARATION_M apart. Greedy by (cost, lower id, higher id), a
 * total order, so input order never matters. Unused candidates become End_Caps sorted by ID.
 */
export function findPortalsDetailed(
  graph: Graph,
  bbox: Bbox,
  exclude: ReadonlySet<number>,
): { portals: Portal[]; endCaps: EndCap[] } {
  const { halfW, halfH } = halfExtents(bbox);
  const degrees = junctionDegrees(graph);
  const cands: Candidate[] = [];
  for (const j of graph.junctions.values()) {
    if (degrees.get(j.id) !== 1 || exclude.has(j.id)) continue;
    const e = edgeInfo(halfW, halfH, j);
    if (e.distance <= BOUNDARY_TOLERANCE_M) cands.push({ id: j.id, x: j.x, y: j.y, side: e.side, u: e.u });
  }
  cands.sort((p, q) => p.id - q.id);
  const used = new Set<number>();
  const out: Portal[] = [];

  const phase1: Pair[] = [];
  for (const a of cands) {
    for (const b of cands) {
      if (a.id >= b.id || OPPOSITE[a.side] !== b.side || distSqCm(a, b) < MIN_SEP_SQ_CM) continue;
      phase1.push(orderPair(a, b, Math.round(Math.abs(a.u - b.u) * 1e6)));
    }
  }
  takeGreedy(phase1, used, out);

  const phase2: Pair[] = [];
  for (const a of cands) {
    if (used.has(a.id)) continue;
    for (const b of cands) {
      if (a.id >= b.id || used.has(b.id) || a.side === b.side) continue;
      const d = distSqCm(a, b);
      if (d >= MIN_SEP_SQ_CM) phase2.push(orderPair(a, b, d));
    }
  }
  takeGreedy(phase2, used, out);

  const endCaps = cands.filter((c) => !used.has(c.id)).map((c) => ({ junctionId: c.id, side: c.side }));
  return { portals: out.sort((p, q) => p.from - q.from), endCaps };
}

/** The wrap links of `findPortalsDetailed`. Empty list when none. */
export function findPortals(graph: Graph, bbox: Bbox, exclude: ReadonlySet<number>): Portal[] {
  return findPortalsDetailed(graph, bbox, exclude).portals;
}

/** Predicate for `removeDeadEnds`: is this junction a boundary candidate for the given Bbox? */
export function boundaryPredicate(bbox: Bbox): (pt: { x: number; y: number }) => boolean {
  const { halfW, halfH } = halfExtents(bbox);
  return (pt) => isBoundary(halfW, halfH, pt);
}
