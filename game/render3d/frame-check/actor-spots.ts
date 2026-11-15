// Development-only helper for `__frameCheck.run({ actorsOut: true })` (task 15.1).
// Picks five separated street junctions near the middle of the maze for Woody and the four monsters, so FC5 can
// be measured with every Actor out of the den and apart from the others. Pure and deterministic.
import type { Maze } from "../../../maze/types";

/** Fraction of the half-extent of the junction box that a candidate may lie within. */
const CENTRAL_SHARE = 0.6;

/**
 * Junction ids for [Woody, Wolfy, Drac, Mummie, Franky]. The den and the puppy start are never chosen.
 * Candidates are the junctions in the central part of the maze; the first pick is the one nearest the centre,
 * the others follow by farthest-point sampling (largest distance to the picks so far, ties by lower id).
 * Returns fewer than five ids only when the maze has fewer than five usable junctions.
 */
export function pickActorJunctions(maze: Maze, count = 5): number[] {
  const usable = maze.junctions.filter((j) => j.id !== maze.den && j.id !== maze.puppyStart);
  if (usable.length === 0) return [];
  const xs = usable.map((j) => j.x);
  const ys = usable.map((j) => j.y);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
  const cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  const hx = (Math.max(...xs) - Math.min(...xs)) / 2;
  const hy = (Math.max(...ys) - Math.min(...ys)) / 2;
  const central = usable.filter((j) => Math.abs(j.x - cx) <= hx * CENTRAL_SHARE && Math.abs(j.y - cy) <= hy * CENTRAL_SHARE);
  const pool = central.length >= count ? central : usable;
  const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
  const first = pool.reduce((best, j) => {
    const d = dist(j, { x: cx, y: cy });
    const bd = dist(best, { x: cx, y: cy });
    return d < bd || (d === bd && j.id < best.id) ? j : best;
  });
  const picks = [first];
  while (picks.length < Math.min(count, pool.length)) {
    let best = pool[0]!;
    let bestD = -1;
    for (const j of pool) {
      if (picks.includes(j)) continue;
      const d = Math.min(...picks.map((p) => dist(j, p)));
      if (d > bestD || (d === bestD && j.id < best.id)) { best = j; bestD = d; }
    }
    picks.push(best);
  }
  return picks.map((j) => j.id);
}
