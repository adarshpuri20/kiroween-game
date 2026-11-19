// Frame_Check pixel classes (design.md, "Frame checks"). Development-only: imported by the
// frame-check hook and tests, never by production code.

/** Class names in id order; the id of a class is its index. */
export const CLASS_NAMES = [
  "sky",
  "mist",
  "slabTop",
  "slabSide",
  "asphalt",
  "laneMarking",
  "crosswalk",
  "portal",
  "kerb",
  "sidewalk",
  "wall",
  "window",
  "roof",
  "green",
  "plaza",
  "tree",
  "lamp",
  "lampPool",
  "actorWoody",
  "actorWolfy",
  "actorDrac",
  "actorMummie",
  "actorFranky",
  "actorDisc",
  "pickup",
  "spotlightWoody",
  "spotlightWolfy",
  "spotlightDrac",
  "spotlightMummie",
  "spotlightFranky",
  "other",
] as const;

export type ClassName = (typeof CLASS_NAMES)[number];

export const CLASS_ID = Object.fromEntries(CLASS_NAMES.map((n, i) => [n, i])) as Record<ClassName, number>;

/** The five Actor classes, in the order FC5 reports them. */
export const ACTOR_CLASSES = ["actorWoody", "actorWolfy", "actorDrac", "actorMummie", "actorFranky"] as const;

/** Classes FC5 leaves out of the environment ring around an Actor. */
export const RING_EXCLUDED_CLASSES: readonly ClassName[] = [...ACTOR_CLASSES, "actorDisc", "pickup", "lampPool"];

export type ActorClass = (typeof ACTOR_CLASSES)[number];

/** Tracking_Spotlight pool class of each Actor, in the same order as ACTOR_CLASSES. */
export const SPOTLIGHT_CLASSES = [
  "spotlightWoody", "spotlightWolfy", "spotlightDrac", "spotlightMummie", "spotlightFranky",
] as const;

/**
 * Classes the FC5 ring leaves out for `actor`: the base list plus the pool class of every Actor, the actor's own and the
 * other four (task 14.4, Requirement 37.18, design F6.6). Actor markers are ground markers, not scenery. The geometric
 * masks (own-disc-mask.ts) catch the same discs and pools under a blob, where the ID class is `other`.
 */
export function ringExcluded(_actor: ActorClass): readonly ClassName[] {
  return [...RING_EXCLUDED_CLASSES, ...SPOTLIGHT_CLASSES];
}
