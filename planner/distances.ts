// Dijkstra over integer millimetres from a Position.
import { MinHeap } from "./heap";
import type { MazeIndex } from "./maze-index";
import type { PlannerError, Position, Result } from "./types";

export type Seed = { junctionId: number; costMm: number };

/**
 * Junction seeds for a Position: a Junction gives cost 0; a Corridor Position at d
 * gives {from: d, to: L - d} in millimetres. A self-loop keeps the smaller cost.
 * Unknown references give a PlannerError.
 */
export function seedsOf(index: MazeIndex, pos: Position): Result<Seed[], PlannerError> {
  if (pos.kind === "junction") {
    if (!index.junctions.has(pos.junctionId)) {
      return { ok: false, error: { kind: "unknown-junction", junctionId: pos.junctionId } };
    }
    return { ok: true, value: [{ junctionId: pos.junctionId, costMm: 0 }] };
  }
  const ic = index.corridors.get(pos.corridorId);
  if (!ic) return { ok: false, error: { kind: "unknown-corridor", corridorId: pos.corridorId } };
  const c = ic.corridor;
  if (!Number.isFinite(pos.distance) || pos.distance < 0 || pos.distance > c.length) {
    return {
      ok: false,
      error: { kind: "distance-out-of-range", corridorId: pos.corridorId, distance: pos.distance },
    };
  }
  const dMm = Math.min(ic.lengthMm, Math.max(0, Math.round(pos.distance * 1000)));
  const fromCost = dMm;
  const toCost = ic.lengthMm - dMm;
  if (c.from === c.to) {
    return { ok: true, value: [{ junctionId: c.from, costMm: Math.min(fromCost, toCost) }] };
  }
  return {
    ok: true,
    value: [
      { junctionId: c.from, costMm: fromCost },
      { junctionId: c.to, costMm: toCost },
    ],
  };
}

/** Shortest distance in millimetres from the source Position to every reachable Junction. */
export function distancesFrom(
  index: MazeIndex,
  source: Position,
): Result<Map<number, number>, PlannerError> {
  const seeds = seedsOf(index, source);
  if (!seeds.ok) return seeds;
  const dist = new Map<number, number>();
  const heap = new MinHeap();
  for (const s of seeds.value) {
    const known = dist.get(s.junctionId);
    if (known === undefined || s.costMm < known) {
      dist.set(s.junctionId, s.costMm);
      heap.push({ distanceMm: s.costMm, junctionId: s.junctionId });
    }
  }
  for (let item = heap.pop(); item !== undefined; item = heap.pop()) {
    if (item.distanceMm > (dist.get(item.junctionId) ?? Infinity)) continue; // stale entry
    for (const inc of index.incident.get(item.junctionId) ?? []) {
      const next = item.distanceMm + inc.lengthMm;
      const known = dist.get(inc.other);
      if (known === undefined || next < known) {
        dist.set(inc.other, next);
        heap.push({ distanceMm: next, junctionId: inc.other });
      }
    }
  }
  return { ok: true, value: dist };
}
