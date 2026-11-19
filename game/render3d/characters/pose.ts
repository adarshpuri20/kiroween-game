/**
 * Pure actor pose: tail wag and ear flop from the sim tick only (no clock, no randomness). Since task 15.5 the leg
 * swing, bob and lean are the Walk_Pose (gait/), driven by distance; only the tail and ears stay here.
 * Both fields are exactly 0 under Reduce_Motion (tail and ears still, Requirement 4.4 and 38.11). Writes into `out`.
 */
import type { WolfyForm } from "../actors";

export type ActorKind = "woody" | "wolfy" | "drac" | "mummie" | "franky";
export type ActorPose = { tail: number; ear: number };

type Limits = {
  /** Angular frequency (rad per tick) of the ear flop while moving. */
  w: number;
  /** Tail wag amplitude (rad) and frequency divisor (phase = tick / tailDiv). */
  tail: number; tailDiv: number;
  /** Ear flop amplitude (rad) while moving. */
  ear: number;
};

/** Only Woody and Wolfy have a tail and ears. */
export const POSE_LIMITS: Readonly<Record<ActorKind, Limits>> = {
  woody: { w: 0.5, tail: 0.5, tailDiv: 4, ear: 0.2 },
  wolfy: { w: 0.45, tail: 0.3, tailDiv: 5, ear: 0.15 },
  drac: { w: 0.35, tail: 0, tailDiv: 1, ear: 0 },
  mummie: { w: 0.22, tail: 0, tailDiv: 1, ear: 0 },
  franky: { w: 0.3, tail: 0, tailDiv: 1, ear: 0 },
};

/** Writes into `out`. Phase comes from `tick` only. All zero when reduceMotion is true. */
export function actorPose(
  out: ActorPose, kind: ActorKind, tick: number, moving: boolean, reduceMotion: boolean, form: WolfyForm,
): ActorPose {
  if (reduceMotion) {
    out.tail = 0; out.ear = 0;
    return out;
  }
  const p = POSE_LIMITS[kind];
  out.tail = p.tail * Math.sin(tick / p.tailDiv);
  out.ear = moving && form !== "den" ? p.ear * Math.sin(tick * p.w + 1) : 0;
  return out;
}
