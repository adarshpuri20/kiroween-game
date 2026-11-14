/**
 * Pure actor pose: run swing, bob, tail wag, ear flop and lean from the sim tick only (no clock, no randomness).
 * All fields are exactly 0 under Reduce_Motion. Writes into `out`, so nothing is allocated per frame.
 */
import type { WolfyForm } from "../actors";

export type ActorKind = "woody" | "wolfy" | "drac" | "mummie" | "franky";
export type ActorPose = { swing: number; bob: number; tail: number; ear: number; lean: number };

type Limits = {
  /** Swing amplitude (rad) and angular frequency (rad per tick) while moving. */
  A: number; w: number;
  /** Bob amplitude while moving (model units). */
  B: number;
  /** Tail wag amplitude (rad) and frequency divisor (phase = tick / tailDiv). */
  tail: number; tailDiv: number;
  /** Ear flop amplitude (rad) while moving. */
  ear: number;
  /** Lean amplitude (rad) while moving. */
  lean: number;
};

/** Mummie has the lowest frequency and amplitude (slowest). */
export const POSE_LIMITS: Readonly<Record<ActorKind, Limits>> = {
  woody: { A: 0.45, w: 0.5, B: 0.5, tail: 0.5, tailDiv: 4, ear: 0.2, lean: 0.05 },
  wolfy: { A: 0.5, w: 0.45, B: 0.45, tail: 0.3, tailDiv: 5, ear: 0.15, lean: 0.08 },
  drac: { A: 0.35, w: 0.35, B: 0.4, tail: 0, tailDiv: 1, ear: 0, lean: 0.05 },
  mummie: { A: 0.25, w: 0.22, B: 0.3, tail: 0, tailDiv: 1, ear: 0, lean: 0.04 },
  franky: { A: 0.4, w: 0.3, B: 0.4, tail: 0, tailDiv: 1, ear: 0, lean: 0.06 },
};

export const IDLE_BOB = 0.3;
export const IDLE_BOB_DIV = 12;

/** Writes into `out`. Phase comes from `tick` only. All zero when reduceMotion is true. */
export function actorPose(
  out: ActorPose, kind: ActorKind, tick: number, moving: boolean, reduceMotion: boolean, form: WolfyForm,
): ActorPose {
  if (reduceMotion) {
    out.swing = 0; out.bob = 0; out.tail = 0; out.ear = 0; out.lean = 0;
    return out;
  }
  const p = POSE_LIMITS[kind];
  const run = moving && form !== "den";
  const phase = tick * p.w;
  out.tail = p.tail * Math.sin(tick / p.tailDiv);
  if (run) {
    const s = Math.sin(phase);
    out.swing = p.A * s;
    out.bob = p.B * Math.abs(s);
    out.ear = p.ear * Math.sin(phase + 1);
    out.lean = p.lean * s;
  } else {
    out.swing = 0;
    out.bob = IDLE_BOB * Math.sin(tick / IDLE_BOB_DIV);
    out.ear = 0;
    out.lean = 0;
  }
  return out;
}
