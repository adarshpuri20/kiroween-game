/**
 * Pure triangle and draw-call model for the Frame_Budget (visual-city-shape task 2.2, Requirements
 * 14.1 to 14.4, 15.1). Pass lists come from quality/pass-list.ts, so the model cannot disagree with
 * the pipeline about which passes a tier runs.
 *
 * Calibration. `ACTORS` and `OTHER` are the exact per-pass numbers measured on the current Gaslamp
 * scene by tests/game/render3d/pipeline/triangle-split.test.ts (task 2.1). They are what the scene
 * costs without the new city, so the model reproduces the measured rows exactly. The city rules
 * (buildings, streets, slab, trees) are estimates from the design and are replaced by measurements
 * once the new city is built (task 14.3).
 */
import { type PassName, passList } from "../quality/pass-list";
import type { QualityTier } from "../quality/tier-selector";

/** The caps are fixed. Never raise them (Requirement 14.3). */
export const FRAME_BUDGET = Object.freeze({ calls: 80, triangles: 250_000 });

export type Category =
  | "buildings"
  | "streets"
  | "slab"
  | "trees"
  | "actors"
  | "other"
  | "shadow"
  | "silhouette"
  | "spotlight";
/**
 * `shadowTrees`, `roofCoarseShare` and `actorShadow` are the caster-detail levers (Spec C task 2.5).
 * Omitted means the default: trees cast, coarse roof share 40%, Actors cast.
 */
export type Detail = {
  facade: 0 | 1 | 2;
  treeScale: number;
  footprintKeep: number;
  shadowTrees?: boolean;
  roofCoarseShare?: number;
  actorShadow?: boolean;
};
export type Counts = {
  footprints: number;
  segments: number;
  roofCapTris: number;
  streetSegments: number;
  junctions: number;
  trees: number;
  /** Roof feature triangles per tier (design: High 60,000, Medium 36,000, Low 12,000). */
  roofAllowance: Readonly<Record<QualityTier, number>>;
  /** Triangles of the merged Actor body mesh (design estimate 6,000; measured by task 2.4). */
  shadowCasters: number;
};
export type TierCost = {
  calls: number;
  triangles: number;
  byCategory: Record<Category, number>;
  /** Full-screen post-pass triangles, counted in `triangles` but in no category. */
  fixed: number;
};

type PassKey = "main" | "gtao" | "bloom";
type PerPass = Readonly<Record<PassKey, { tris: number; calls: number }>>;

/** Measured by task 2.1: Woody, four Monsters (five rigs). */
const ACTORS: PerPass = {
  main: { tris: 15_864, calls: 14 },
  gtao: { tris: 8_076, calls: 5 },
  bloom: { tris: 1_216, calls: 4 },
};
/** Measured by task 2.1: everything else drawn. The main pass differs by tier (contact blobs). */
const OTHER: Readonly<Record<QualityTier, PerPass>> = {
  // Re-measured after the P1 bone (task 12.1): main -114,000, bloom -11,400.
  high: {
    main: { tris: 32_392, calls: 11 },
    gtao: { tris: 10_836, calls: 3 },
    bloom: { tris: 8_548, calls: 3 },
  },
  medium: {
    main: { tris: 32_608, calls: 12 },
    gtao: { tris: 0, calls: 0 },
    bloom: { tris: 8_548, calls: 3 },
  },
  low: {
    main: { tris: 32_608, calls: 12 },
    gtao: { tris: 0, calls: 0 },
    bloom: { tris: 0, calls: 0 },
  },
};

/** Full-screen costs, as counted in tests/game/render3d/pipeline/pass-cost.ts (one triangle per quad). */
const GTAO_FULLSCREEN = 4;
const BLOOM_FULLSCREEN = 14; // UnrealBloom 13 + additive blend 1
const OUTPUT_FULLSCREEN = 1;
const VIGNETTE_CALLS = 1;
const VIGNETTE_TRIS = 2;

/** City rules (estimates, see the file comment). */
const WALL_TRIS_PER_SEGMENT: Readonly<Record<0 | 1 | 2, number>> = { 0: 10, 1: 6, 2: 2 };
const ROOF_RING_TRIS_PER_SEGMENT = 2; // F0 only
const LOW_WALL_TRIS_PER_SEGMENT = 2; // wallsLow is always the F2 shape
const ASPHALT_SIDEWALK_TRIS_PER_STREET_SEGMENT = 24;
const ASPHALT_SIDEWALK_TRIS_PER_JUNCTION = 8;
const DETAIL_TRIS_PER_STREET_SEGMENT = 22;
const DETAIL_TRIS_PER_JUNCTION = 40;
const DECK_TRIS = 2_600;
const MIST_TRIS = 700;
const TREE_TRIS = 26;
const SPOTLIGHT_TRIS = 120; // five more 24-triangle disc instances, no extra call
export const DEFAULT_ROOF_COARSE_SHARE = 0.4;

function passKeys(passes: readonly PassName[]): PassKey[] {
  const keys: PassKey[] = ["main"];
  if (passes.includes("gtao")) keys.push("gtao");
  if (passes.includes("bloom")) keys.push("bloom");
  return keys;
}

/** Counts after `footprintKeep` (footprints are dropped smallest first, so scale proportionally). */
function kept(counts: Counts, detail: Detail) {
  const k = Math.min(1, Math.max(0, detail.footprintKeep));
  return {
    segments: Math.round(counts.segments * k),
    roofCapTris: Math.round(counts.roofCapTris * k),
    trees: Math.round(counts.trees * Math.min(1, Math.max(0, detail.treeScale))),
  };
}

export function modelCost(tier: QualityTier, counts: Counts, detail: Detail): TierCost {
  const passes = passList(tier);
  const keys = passKeys(passes);
  const k = kept(counts, detail);
  const by: Record<Category, number> = {
    buildings: 0, streets: 0, slab: 0, trees: 0, actors: 0, other: 0, shadow: 0, silhouette: 0, spotlight: 0,
  };
  let calls = 0;

  const add = (cat: Category, tris: number, c: number) => {
    by[cat] += tris;
    calls += c;
  };

  const streetBase =
    ASPHALT_SIDEWALK_TRIS_PER_STREET_SEGMENT * counts.streetSegments +
    ASPHALT_SIDEWALK_TRIS_PER_JUNCTION * counts.junctions;
  const streetDetail =
    DETAIL_TRIS_PER_STREET_SEGMENT * counts.streetSegments + DETAIL_TRIS_PER_JUNCTION * counts.junctions;

  for (const key of keys) {
    add("actors", ACTORS[key].tris, ACTORS[key].calls);
    add("other", OTHER[tier][key].tris, OTHER[tier][key].calls);
    if (key === "main") {
      const ring = detail.facade === 0 ? ROOF_RING_TRIS_PER_SEGMENT * k.segments : 0;
      add("buildings", WALL_TRIS_PER_SEGMENT[detail.facade] * k.segments, 1); // walls
      add("buildings", k.roofCapTris + ring, 1); // roofs
      add("streets", streetBase, 2); // asphalt, sidewalk
      add("streets", streetDetail, 1); // streetDetail
      add("slab", DECK_TRIS, 1); // deck
      add("slab", MIST_TRIS, 1); // mist
      if (tier !== "low") add("trees", TREE_TRIS * k.trees, 1);
      add("buildings", counts.roofAllowance[tier], 1); // roofDetail
      add("silhouette", counts.shadowCasters, 1); // through-wall outlines
      add("spotlight", SPOTLIGHT_TRIS, 0);
    } else if (key === "gtao") {
      add("buildings", LOW_WALL_TRIS_PER_SEGMENT * k.segments, 1); // wallsLow
      add("streets", streetBase, 2);
      add("slab", DECK_TRIS, 1);
    } else {
      add("buildings", LOW_WALL_TRIS_PER_SEGMENT * k.segments, 1); // wallsLow
      add("buildings", k.roofCapTris, 1); // roofsLow
    }
  }

  if (tier !== "low") {
    // Shadow depth draws: walls, coarse roofs, trees, Actors. Each is one call (design, Frame_Budget).
    const share = detail.roofCoarseShare ?? DEFAULT_ROOF_COARSE_SHARE;
    const ring = detail.facade === 0 ? ROOF_RING_TRIS_PER_SEGMENT * k.segments : 0;
    add("shadow", WALL_TRIS_PER_SEGMENT[detail.facade] * k.segments, 1);
    add("shadow", k.roofCapTris + ring + Math.round(counts.roofAllowance[tier] * share), 1);
    if (detail.shadowTrees !== false) add("shadow", TREE_TRIS * k.trees, 1);
    if (detail.actorShadow !== false) add("shadow", counts.shadowCasters, 1);
  }

  // The vignette is folded into the grade pass at High and Medium (task 11.1); only Low draws it separately.
  let fixed = 0;
  if (tier === "low") {
    fixed += VIGNETTE_TRIS;
    calls += VIGNETTE_CALLS;
  }
  if (passes.includes("gtao")) {
    fixed += GTAO_FULLSCREEN;
    calls += GTAO_FULLSCREEN;
  }
  if (passes.includes("bloom")) {
    fixed += BLOOM_FULLSCREEN;
    calls += BLOOM_FULLSCREEN;
  }
  if (passes.includes("output")) {
    fixed += OUTPUT_FULLSCREEN;
    calls += OUTPUT_FULLSCREEN;
  }

  const triangles = fixed + Object.values(by).reduce((a, b) => a + b, 0);
  return { calls, triangles, byCategory: by, fixed };
}

const TIERS: readonly QualityTier[] = ["high", "medium", "low"];

function fits(counts: Counts, detail: Detail): boolean {
  return TIERS.every((t) => {
    const c = modelCost(t, counts, detail);
    return c.calls <= FRAME_BUDGET.calls && c.triangles <= FRAME_BUDGET.triangles;
  });
}

/** The Triangle_Lever_Order: facade F0 to F2, then trees 1 to 0, then footprints 1.0 to 0.5. */
export function leverLadder(): readonly Detail[] {
  const out: Detail[] = [];
  for (const facade of [0, 1, 2] as const) out.push({ facade, treeScale: 1, footprintKeep: 1 });
  for (const treeScale of [0.5, 0.25, 0]) out.push({ facade: 2, treeScale, footprintKeep: 1 });
  // Caster-detail levers (Spec C task 2.5): cheaper than losing buildings, and no map-size lever exists.
  const base = { facade: 2 as const, treeScale: 0, footprintKeep: 1 };
  out.push({ ...base, shadowTrees: false });
  out.push({ ...base, shadowTrees: false, roofCoarseShare: 0.25 });
  out.push({ ...base, shadowTrees: false, roofCoarseShare: 0.25, actorShadow: false });
  const casters = { shadowTrees: false, roofCoarseShare: 0.25, actorShadow: false };
  for (let i = 1; i <= 5; i++) {
    out.push({ ...base, ...casters, footprintKeep: Math.round((1 - i / 10) * 10) / 10 });
  }
  return out;
}

export function chooseLevers(
  counts: Counts,
): { ok: true; detail: Detail } | { ok: false; reason: string; best: Detail; cost: TierCost } {
  const ladder = leverLadder();
  for (const detail of ladder) if (fits(counts, detail)) return { ok: true, detail };
  const best = ladder[ladder.length - 1]!;
  const cost = modelCost("high", counts, best);
  return {
    ok: false,
    reason: `High needs ${cost.triangles} triangles and ${cost.calls} calls at the last lever setting; caps are ${FRAME_BUDGET.triangles} and ${FRAME_BUDGET.calls}`,
    best,
    cost,
  };
}
