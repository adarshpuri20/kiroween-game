// Per-actor FC5 ring report (characters-feel-world task 14.1, design.md F6.3, Requirements 37.2, 37.3, 37.6).
// Pure: reads the frames the FC5 check already measured and changes no FC5 value.
import { ACTOR_CLASSES } from "./classes";
import type { ClassName } from "./classes";
import { MIN_CLASS_PIXELS } from "./thresholds";
import type { ActorCheck } from "./metrics";
import type { OwnDiscMask } from "./own-disc-mask";
import {
  otherActorsInRing, ringByClass, ringEffectSource, ringExcludedCounts, ringPixels, ringRegion, RING_EFFECTS,
} from "./ring-sources";
import type { RingEffect, RingSource } from "./ring-sources";

export type RingReport = {
  actor: ClassName;
  /** Equals `fc5.actors[i].ringPixels`. */
  ringPixels: number;
  /** Equals `fc5.actors[i].ringMean`. */
  ringMean: number;
  /** Partition of the counted ring pixels by ID class: the pixels sum to `ringPixels`, the shares to 1. */
  byClass: RingSource[];
  /** Pixels the FC5 definition dropped from the ring region, by class ("ownMask" / "otherMask": any actor's disc and pool by position). */
  excluded: Record<string, number>;
  /** Overlay view (may overlap byClass): ring pixels a post effect changes. Empty when none. */
  byEffect: RingSource[];
  /** Other actors whose disc or pool has at least one pixel in the ring region; [] when none. */
  otherActorsInRing: string[];
  /** FC5 ratio of the same frame re-rendered with the effect off (the measured ratio when no such frame was given). */
  ratioWithout: Record<RingEffect, number>;
};

/** One colour frame re-rendered with a post effect off: its luminance, and the FC5 ratio of each actor measured on it. */
export type EffectOffFrame = { lum: ArrayLike<number>; ratios: readonly number[] };

export type RingReportInput = {
  ids: ArrayLike<number>;
  /** Luminance of the colour frame as drawn (`luminanceFrame`). */
  lum: ArrayLike<number>;
  width: number;
  height: number;
  /** `fc5.actors` of the same frame. */
  actors: readonly ActorCheck[];
  masks?: readonly (OwnDiscMask | null | undefined)[];
  without?: Partial<Record<RingEffect, EffectOffFrame>>;
};

export function ringReports(input: RingReportInput): RingReport[] {
  const { ids, lum, width: w, height: h, actors, masks = [], without = {} } = input;
  return ACTOR_CLASSES.map((name, a) => {
    const check = actors[a]!;
    const ratioWithout = { tension: check.ratio, deathLook: check.ratio };
    for (const e of RING_EFFECTS) ratioWithout[e] = without[e]?.ratios[a] ?? check.ratio;
    // Like FC5 itself, an actor under MIN_CLASS_PIXELS has no ring.
    if (check.pixels < MIN_CLASS_PIXELS) {
      return { actor: name, ringPixels: 0, ringMean: 0, byClass: [], excluded: {}, byEffect: [], otherActorsInRing: [], ratioWithout };
    }
    const ring = ringPixels(name, ids, w, h, masks);
    const byEffect: RingSource[] = [];
    for (const e of RING_EFFECTS) {
      const off = without[e];
      const src = off ? ringEffectSource(e, lum, off.lum, ring) : null;
      if (src) byEffect.push(src);
    }
    return {
      actor: name,
      ringPixels: check.ringPixels,
      ringMean: check.ringMean,
      byClass: ringByClass(lum, ids, ring),
      excluded: ringExcludedCounts(name, ids, w, h, masks),
      byEffect,
      otherActorsInRing: otherActorsInRing(a, ringRegion(name, ids, w, h), w, masks),
      ratioWithout,
    };
  });
}
