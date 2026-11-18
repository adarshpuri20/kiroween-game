// Flee rule: one step towards the option that is farthest from the threat.
import { distancesFrom, seedsOf } from "./distances";
import { canonical, isPortalIncidence } from "./maze-index";
import type { Incidence, MazeIndex } from "./maze-index";
import type { Plan, PlannerError, Position, Result, Traversal } from "./types";

const UNREACHABLE = -1;

function emptyPlan(): Result<Plan, PlannerError> {
  return { ok: true, value: { steps: [], length: 0 } };
}

/** True when `last` is the step by which Wolfy arrived at Junction `junctionId` through `inc`. */
function isArrival(inc: Incidence, junctionId: number, last: Traversal | null): boolean {
  if (!last || last.corridorId !== inc.corridorId || last.toJunction !== junctionId) return false;
  // A portal step always runs 0 -> 1, so the arriving Incidence is the one at the arrival Junction.
  if (isPortalIncidence(inc)) return true;
  const arrivedAtStart = last.toDistance === 0;
  return inc.end === (arrivedAtStart ? "start" : "end");
}

/**
 * One-step Plan that flees from `threat`. On a Junction the options are its Incidences except
 * the arrival one (all of them for a Dead_End); between Junctions they are the two end
 * Junctions of the Corridor. The highest distance from the threat wins; ties go to the smaller
 * `(corridorId, end)` or, mid-Corridor, the smaller Junction_ID. Never throws.
 */
export function planFlee(
  index: MazeIndex,
  from: Position,
  threat: Position,
  last: Traversal | null,
): Result<Plan, PlannerError> {
  const seeds = seedsOf(index, from);
  if (!seeds.ok) return seeds;
  const dist = distancesFrom(index, threat);
  if (!dist.ok) return dist;
  const dW = dist.value;
  const score = (junctionId: number): number => dW.get(junctionId) ?? UNREACHABLE;

  const pos = canonical(index, from);

  if (pos.kind === "junction") {
    const all = index.incident.get(pos.junctionId) ?? [];
    const fresh = all.filter((inc) => !isArrival(inc, pos.junctionId, last));
    const options = fresh.length > 0 ? fresh : all;
    let best: Incidence | undefined;
    for (const inc of options) {
      // Options are sorted by (corridorId, end), so a strict > keeps the smaller on ties.
      if (!best || score(inc.other) > score(best.other)) best = inc;
    }
    if (!best) return emptyPlan();
    const portal = isPortalIncidence(best);
    const step: Traversal = {
      corridorId: best.corridorId,
      fromDistance: best.end === "start" || portal ? 0 : best.length,
      toDistance: best.end === "start" || portal ? best.length : 0,
      fromJunction: pos.junctionId,
      toJunction: best.other,
    };
    return { ok: true, value: { steps: [step], length: best.lengthMm / 1000 } };
  }

  const ic = index.corridors.get(pos.corridorId);
  if (!ic) return { ok: false, error: { kind: "unknown-corridor", corridorId: pos.corridorId } };
  const c = ic.corridor;
  const dMm = Math.min(ic.lengthMm, Math.max(0, Math.round(pos.distance * 1000)));
  // Leave through the `from` end (towards distance 0) unless the `to` end is strictly better,
  // or ties with a smaller Junction_ID.
  const toward0 = { junction: c.from, target: 0, mm: dMm };
  const towardL = { junction: c.to, target: c.length, mm: ic.lengthMm - dMm };
  const s0 = score(toward0.junction);
  const sL = score(towardL.junction);
  const pickL = sL > s0 || (sL === s0 && towardL.junction < toward0.junction);
  const pick = pickL ? towardL : toward0;
  const step: Traversal = {
    corridorId: pos.corridorId,
    fromDistance: pos.distance,
    toDistance: pick.target,
    fromJunction: null,
    toJunction: pick.junction,
  };
  return { ok: true, value: { steps: [step], length: pick.mm / 1000 } };
}
