// Junction turn choice for Woody. Pure; no I/O, no randomness.
import type { Incidence } from "../../planner/maze-index";
import type { Vec } from "../../planner/types";

/** The Incidence Woody arrived through. */
export type Arrival = { corridorId: string; end: "start" | "end" };

export type TurnChoice = { incidence: Incidence; usedPressed: boolean };

/** Cosines within this distance count as equal (tie goes to the smaller (corridorId, end)). */
export const TIE_EPSILON = 1e-9;

const dot = (a: Vec, b: Vec): number => a.x * b.x + a.y * b.y;

function isArrival(inc: Incidence, arrivedBy: Arrival | null): boolean {
  return arrivedBy !== null && inc.corridorId === arrivedBy.corridorId && inc.end === arrivedBy.end;
}

/** Largest cosine wins; a cosine within TIE_EPSILON of the best keeps the earlier (smaller) entry. */
function best(candidates: readonly Incidence[], toward: Vec): Incidence | null {
  let pick: Incidence | null = null;
  let bestCos = -Infinity;
  for (const inc of candidates) {
    const c = dot(toward, inc.heading);
    if (pick === null || c > bestCos + TIE_EPSILON) {
      pick = inc;
      bestCos = c;
    }
  }
  return pick;
}

/**
 * Choose the Incidence Woody leaves a Junction through.
 * `incidences` must be in canonical order (sorted by corridorId, end), as the Maze index gives them.
 * With a press, every Incidence (the arrival one too) qualifies when its cosine to the press
 * is at least `toleranceCos`. Otherwise the arrival Incidence is excluded and the Incidences
 * are ranked against `heading`. Returns null when Woody must stop (Dead_End, Requirement 4.7).
 */
export function chooseOutgoing(
  incidences: readonly Incidence[],
  pressed: Vec | null,
  heading: Vec,
  arrivedBy: Arrival | null,
  toleranceCos: number,
): TurnChoice | null {
  if (pressed !== null) {
    const qualifying = incidences.filter((i) => dot(pressed, i.heading) >= toleranceCos - TIE_EPSILON);
    const pick = best(qualifying, pressed);
    if (pick !== null) return { incidence: pick, usedPressed: true };
  }
  const others = incidences.filter((i) => !isArrival(i, arrivedBy));
  const pick = best(others, heading);
  return pick === null ? null : { incidence: pick, usedPressed: false };
}
