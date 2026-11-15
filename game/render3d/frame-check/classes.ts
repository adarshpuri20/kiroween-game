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
  "other",
] as const;

export type ClassName = (typeof CLASS_NAMES)[number];

export const CLASS_ID = Object.fromEntries(CLASS_NAMES.map((n, i) => [n, i])) as Record<ClassName, number>;

/** The five Actor classes, in the order FC5 reports them. */
export const ACTOR_CLASSES = ["actorWoody", "actorWolfy", "actorDrac", "actorMummie", "actorFranky"] as const;

/** Classes FC5 leaves out of the environment ring around an Actor. */
export const RING_EXCLUDED_CLASSES: readonly ClassName[] = [...ACTOR_CLASSES, "actorDisc", "pickup", "lampPool"];
