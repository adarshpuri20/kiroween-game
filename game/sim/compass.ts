// Screen compass for Woody's turns. Pure; no I/O, no randomness.
//
// The four arrows are compass directions on the player's screen. A street direction in the Local_Plane (x east,
// y north) is first turned into how it looks on screen (`toScreen`: the tilted camera shortens north-south lines),
// then each Junction hands out its arrows with a small assignment:
//   1. Going back the way Woody came belongs to the arrow nearest straight back.
//   2. The other arrows are matched one-to-one to the other streets: as many streets as possible get an arrow, then
//      the smallest total of squared angles, never pairing an arrow with a street more than ASSIGN_MAX_DEG away.
//   3. An arrow left over takes the nearest other street within the Turn_Tolerance (the angle rule used before the
//      compass), so nothing the old rule allowed is lost; otherwise it stays buffered for a later Junction.
// Ties are broken by a fixed order (arrow order up, down, left, right; streets in canonical (corridorId, end) order),
// so the same Junction always gives the same assignment.
import type { Incidence } from "../../planner/maze-index";
import type { Vec } from "../../planner/types";
import type { Arrival } from "./turn";
import { intoScreenAxes } from "./grid-yaw";

export const ARROWS = ["up", "down", "left", "right"] as const;
export type Arrow = (typeof ARROWS)[number];

const ARROW_VEC: Readonly<Record<Arrow, Vec>> = {
  up: { x: 0, y: 1 },
  down: { x: 0, y: -1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};

/** An arrow is never given a street more than this many degrees away from it. */
export const ASSIGN_MAX_DEG = 90;
/** Angles within this many radians count as equal. */
const EPS = 1e-9;

const dot = (a: Vec, b: Vec): number => a.x * b.x + a.y * b.y;

/**
 * How a Local_Plane direction looks on screen: turned into the camera's axes for its Grid_Yaw (play-feel 3.4), then
 * the screen's up-down shortened by `northScale`, then unit length.
 */
export function toScreen(v: Vec, northScale: number, yawDeg = 0): Vec {
  const a = intoScreenAxes(v, yawDeg);
  const x = a.x;
  const y = a.y * northScale;
  const n = Math.hypot(x, y);
  return n > 0 ? { x: x / n, y: y / n } : { x: 0, y: 0 };
}

/** Angle in radians between an arrow and a screen direction (0 to pi). */
function angle(arrow: Arrow, s: Vec): number {
  return Math.acos(Math.max(-1, Math.min(1, dot(ARROW_VEC[arrow], s))));
}

/** The arrows nearest to a screen direction: one, or two on an exact diagonal. */
export function nearestArrows(s: Vec): Arrow[] {
  const scored = ARROWS.map((a) => ({ a, t: angle(a, s) }));
  const best = Math.min(...scored.map((x) => x.t));
  return scored.filter((x) => x.t <= best + 1e-6).map((x) => x.a);
}

function isArrival(inc: Incidence, arrivedBy: Arrival | null): boolean {
  return arrivedBy !== null && inc.corridorId === arrivedBy.corridorId && inc.end === arrivedBy.end;
}

/**
 * The arrow-to-street assignment at a Junction. `incidences` in canonical order (as the Maze index gives them).
 * Returns, for each arrow, the street it takes (or nothing: that arrow is kept for a later Junction).
 */
export function assignArrows(
  incidences: readonly Incidence[],
  arrivedBy: Arrival | null,
  northScale: number,
  toleranceCos: number,
  yawDeg = 0,
): Map<Arrow, Incidence> {
  const out = new Map<Arrow, Incidence>();
  const screen = new Map(incidences.map((i) => [i, toScreen(i.heading, northScale, yawDeg)] as const));
  const back = incidences.find((i) => isArrival(i, arrivedBy));
  // Going back: every arrow nearest to straight back (two only on an exact diagonal).
  if (back !== undefined) for (const a of nearestArrows(screen.get(back)!)) out.set(a, back);

  const arrows = ARROWS.filter((a) => !out.has(a));
  const streets = incidences.filter((i) => i !== back);
  const maxAngle = (ASSIGN_MAX_DEG * Math.PI) / 180 + EPS;

  // Exhaustive search over one-to-one pairings (at most 4 arrows, so it is tiny). Score: most streets covered, then
  // the smallest sum of squared angles; the first pairing found wins a tie, which fixes the order.
  let bestPairs: [Arrow, Incidence][] = [];
  let bestCount = -1;
  let bestCost = Infinity;
  const used = new Set<Incidence>();
  const pairs: [Arrow, Incidence][] = [];
  const search = (k: number, cost: number): void => {
    if (k === arrows.length) {
      if (pairs.length > bestCount || (pairs.length === bestCount && cost < bestCost - EPS)) {
        bestPairs = pairs.slice();
        bestCount = pairs.length;
        bestCost = cost;
      }
      return;
    }
    const arrow = arrows[k]!;
    for (const st of streets) {
      if (used.has(st)) continue;
      const t = angle(arrow, screen.get(st)!);
      if (t > maxAngle) continue;
      used.add(st);
      pairs.push([arrow, st]);
      search(k + 1, cost + t * t);
      pairs.pop();
      used.delete(st);
    }
    search(k + 1, cost); // this arrow takes no street
  };
  search(0, 0);
  for (const [a, st] of bestPairs) out.set(a, st);
  // Left-over arrows: the nearest other street within the Turn_Tolerance (first in canonical order on a tie).
  for (const a of arrows) {
    if (out.has(a)) continue;
    let pick: Incidence | null = null;
    let bestCos = -Infinity;
    for (const st of streets) {
      const c = dot(ARROW_VEC[a], screen.get(st)!);
      if (c >= toleranceCos - EPS && c > bestCos + EPS) { pick = st; bestCos = c; }
    }
    if (pick !== null) out.set(a, pick);
  }
  return out;
}

/** The arrow (if any) for a pressed unit vector; presses are always one of the four arrows. */
export function arrowOf(pressed: Vec): Arrow | null {
  for (const a of ARROWS) if (dot(ARROW_VEC[a], pressed) > 1 - 1e-9) return a;
  return null;
}
