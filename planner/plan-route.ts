// Shortest route between two Positions, with deterministic tie-breaking.
import { distancesFrom, seedsOf } from "./distances";
import { canonical, isPortalIncidence } from "./maze-index";
import type { IndexedCorridor, MazeIndex } from "./maze-index";
import type { Plan, PlannerError, Position, Result, Traversal } from "./types";

type Walk = { steps: Traversal[]; mm: number; direct: boolean; order: number };

function mmOf(ic: IndexedCorridor, d: number): number {
  return Math.min(ic.lengthMm, Math.max(0, Math.round(d * 1000)));
}

function compareSeq(a: readonly Traversal[], b: readonly Traversal[]): number {
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) {
    const x = a[i]?.corridorId ?? "";
    const y = b[i]?.corridorId ?? "";
    if (x < y) return -1;
    if (x > y) return 1;
  }
  return a.length - b.length;
}

function isBetter(a: Walk, b: Walk): boolean {
  if (a.mm !== b.mm) return a.mm < b.mm;
  if (a.direct !== b.direct) return a.direct;
  const c = compareSeq(a.steps, b.steps);
  if (c !== 0) return c < 0;
  return a.order < b.order;
}

function unreachable(junctionId: number): Result<Plan, PlannerError> {
  // The Maze is connected, so this only happens for a malformed Maze.
  return { ok: false, error: { kind: "unknown-junction", junctionId } };
}

/**
 * Shortest route from `start` to `target`. Distances are integer millimetres.
 * Among equal-length routes the smallest Corridor_ID sequence wins; a direct route
 * on the same Corridor wins an exact tie. Never throws; the Maze is not modified.
 */
export function planRoute(
  index: MazeIndex,
  start: Position,
  target: Position,
): Result<Plan, PlannerError> {
  const s0 = seedsOf(index, start);
  if (!s0.ok) return s0;
  const t0 = seedsOf(index, target);
  if (!t0.ok) return t0;
  const s = canonical(index, start);
  const t = canonical(index, target);

  const sIc = s.kind === "corridor" ? index.corridors.get(s.corridorId) : undefined;
  const tIc = t.kind === "corridor" ? index.corridors.get(t.corridorId) : undefined;
  const sMm = s.kind === "corridor" && sIc ? mmOf(sIc, s.distance) : 0;
  const tMm = t.kind === "corridor" && tIc ? mmOf(tIc, t.distance) : 0;

  if (s.kind === "junction" && t.kind === "junction" && s.junctionId === t.junctionId) {
    return { ok: true, value: { steps: [], length: 0 } };
  }
  if (s.kind === "corridor" && t.kind === "corridor" && s.corridorId === t.corridorId && sMm === tMm) {
    return { ok: true, value: { steps: [], length: 0 } };
  }

  const dist = distancesFrom(index, t);
  if (!dist.ok) return dist;
  const toTarget = dist.value;

  // Cost of the final partial step when entering the target Corridor through `end`.
  const finishCost = (corridorId: string, end: "start" | "end"): number | undefined => {
    if (t.kind !== "corridor" || !tIc || corridorId !== t.corridorId) return undefined;
    return end === "start" ? tMm : tIc.lengthMm - tMm;
  };

  /** Walk forward from Junction `j`, always taking the first incidence on a shortest route. */
  const walk = (j0: number, steps: Traversal[], mm0: number): { steps: Traversal[]; mm: number } | number => {
    let j = j0;
    let mm = mm0;
    for (;;) {
      const here = toTarget.get(j);
      if (here === undefined) return j;
      if (t.kind === "junction" && j === t.junctionId) return { steps, mm };
      let moved = false;
      for (const inc of index.incident.get(j) ?? []) {
        const portal = isPortalIncidence(inc);
        const fin = finishCost(inc.corridorId, inc.end);
        if (fin !== undefined && fin === here && t.kind === "corridor") {
          steps.push({
            corridorId: inc.corridorId,
            fromDistance: inc.end === "start" ? 0 : inc.length,
            toDistance: t.distance,
            fromJunction: j,
            toJunction: null,
          });
          return { steps, mm: mm + fin };
        }
        const o = toTarget.get(inc.other);
        if (o !== undefined && inc.lengthMm + o === here) {
          steps.push({
            corridorId: inc.corridorId,
            fromDistance: inc.end === "start" || portal ? 0 : inc.length,
            toDistance: inc.end === "start" || portal ? inc.length : 0,
            fromJunction: j,
            toJunction: inc.other,
          });
          mm += inc.lengthMm;
          j = inc.other;
          moved = true;
          break;
        }
      }
      if (!moved) return j;
    }
  };

  const candidates: Walk[] = [];
  let failed: number | null = null;

  if (s.kind === "junction") {
    const w = walk(s.junctionId, [], 0);
    if (typeof w === "number") return unreachable(w);
    candidates.push({ ...w, direct: false, order: 0 });
  } else if (sIc) {
    const c = sIc.corridor;
    if (t.kind === "corridor" && t.corridorId === s.corridorId) {
      candidates.push({
        steps: [
          {
            corridorId: s.corridorId,
            fromDistance: s.distance,
            toDistance: t.distance,
            fromJunction: null,
            toJunction: null,
          },
        ],
        mm: Math.abs(sMm - tMm),
        direct: true,
        order: -1,
      });
    }
    const exits: { junction: number; cost: number; to: number }[] = [
      { junction: c.from, cost: sMm, to: 0 },
      { junction: c.to, cost: sIc.lengthMm - sMm, to: c.length },
    ];
    exits.forEach((e, order) => {
      if (!toTarget.has(e.junction)) {
        failed = e.junction;
        return;
      }
      const first: Traversal = {
        corridorId: s.kind === "corridor" ? s.corridorId : "",
        fromDistance: s.kind === "corridor" ? s.distance : 0,
        toDistance: e.to,
        fromJunction: null,
        toJunction: e.junction,
      };
      const w = walk(e.junction, [first], e.cost);
      if (typeof w === "number") {
        failed = w;
        return;
      }
      candidates.push({ ...w, direct: false, order });
    });
  }

  let best: Walk | undefined;
  for (const w of candidates) if (!best || isBetter(w, best)) best = w;
  if (!best) return unreachable(failed ?? 0);
  return { ok: true, value: { steps: best.steps, length: best.mm / 1000 } };
}
