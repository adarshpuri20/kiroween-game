// Woody's-view steering: Junction headings are rotated so Woody's own heading points up, then the screen compass
// assigns arrows with no tilt. Pure; no I/O, no randomness.
import type { Incidence } from "../../planner/maze-index";
import type { Vec } from "../../planner/types";
import { chooseOutgoing, type Arrival, type TurnChoice } from "./turn";

/** Rotates a Local_Plane vector so `reference` points up (0, 1). Null when `reference` is zero. */
export function intoWoodyFrame(v: Vec, reference: Vec): Vec | null {
  if (reference.x === 0 && reference.y === 0) return null;
  const t = Math.PI / 2 - Math.atan2(reference.y, reference.x);
  const c = Math.cos(t);
  const s = Math.sin(t);
  return { x: v.x * c - v.y * s, y: v.x * s + v.y * c };
}

/**
 * `chooseOutgoing` in Woody's frame: each Incidence's heading is rotated into the Woody_Frame (order kept), the
 * choice is made with heading (0, 1) and north scale 1, and the original Incidence at the chosen index is returned.
 * With a zero `heading` (round start) it uses the screen compass with `northScale`, as before.
 */
export function chooseInWoodyFrame(
  incidences: readonly Incidence[],
  pressed: Vec | null,
  heading: Vec,
  arrivedBy: Arrival | null,
  toleranceCos: number,
  northScale: number,
  yawDeg = 0,
): TurnChoice | null {
  // Dead_End (claude-work-review Requirement 4, finding R-31): one street, and it is the one Woody came by, or he is
  // standing still there at the round start. Any arrow takes it.
  const only = incidences.length === 1 ? incidences[0] : undefined;
  if (
    only !== undefined &&
    pressed !== null &&
    (arrivedBy === null || (only.corridorId === arrivedBy.corridorId && only.end === arrivedBy.end))
  ) {
    return { incidence: only, usedPressed: true };
  }
  const framed: Incidence[] = [];
  for (const inc of incidences) {
    const h = intoWoodyFrame(inc.heading, heading);
    if (h === null) return chooseOutgoing(incidences, pressed, heading, arrivedBy, toleranceCos, northScale, yawDeg);
    framed.push({ ...inc, heading: h });
  }
  const choice = chooseOutgoing(framed, pressed, { x: 0, y: 1 }, arrivedBy, toleranceCos, 1);
  if (choice === null) return null;
  const original = incidences[framed.indexOf(choice.incidence)];
  return original === undefined ? null : { incidence: original, usedPressed: choice.usedPressed };
}
