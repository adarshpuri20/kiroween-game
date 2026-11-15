/**
 * Roof trim (visual-gothic-tracking task 5.3, Requirements 4.9, 4.10, 15.2).
 * Fits the roof plan set to a tier's triangle allowance. Pure and deterministic.
 *
 * Buildings are ordered by `hash32(seed, id)` descending. Trim levels, applied cumulatively:
 *   0 planned roof   1 merlon spacing 3.0 m to 6.0 m   2 merlons removed   3 second turrets removed
 *   4 towers removed   5 minimum (no merlons, no turrets, no tower; the cheaper of the planned base or a hip).
 * Task 5.5: small detail (merlons) goes first; turret, cap, tower and pitch volumes are trimmed last.
 * The set is trimmed one building at a time through the order, one level at a time, until it fits.
 * Every building keeps a non-flat roof at every level (Requirement 4.10).
 */
import { hash32 } from "../prng";
import type { QualityTier } from "../quality/tier-selector";
import { createCountingMesh } from "./roof-mesh";
import type { RoofMesh } from "./roof-mesh";
import { addGothicRoof } from "./roof-towers";
import type { RoofOptions } from "./roof-towers";
import type { RoofBuildingInput, RoofPlan } from "./roof-style";
import type { Point } from "./ring";
import { MERLON_SPACING_M } from "./roof-gothic";

/** Roof feature triangles (coarse plus detail) per tier. Frozen: never raised. */
export const ROOF_ALLOWANCE: Readonly<Record<QualityTier, number>> = Object.freeze({
  high: 60_000,
  medium: 36_000,
  low: 12_000,
});
/** Share of the allowance that may sit in the shadow-casting coarse mesh (Low has no shadow pass). */
export const ROOF_COARSE_SHARE = 0.4;
export const TRIMMED_MERLON_SPACING_M = 6.0;
export const MAX_TRIM_LEVEL = 5;

export type RoofVariant = { plan: RoofPlan; opts: RoofOptions };

/** The plan and options at trim `level` (0 to 5). Levels 0 to 4 are cumulative. Level 5 has two candidates, see `variantsAt`. */
export function variantAt(plan: RoofPlan, level: number): RoofVariant {
  const l = Math.max(0, Math.min(MAX_TRIM_LEVEL, level));
  const turrets = l >= 5 ? 0 : l >= 3 ? Math.min(1, plan.turrets) : plan.turrets;
  return {
    plan: { base: plan.base, turrets: turrets as 0 | 1 | 2, tower: l >= 4 ? null : plan.tower },
    opts: { merlonSpacing: l >= 1 ? TRIMMED_MERLON_SPACING_M : MERLON_SPACING_M, merlons: l < 2 },
  };
}

/** Candidates at `level`; at level 5 the cheaper of the planned base and a hip is chosen by the caller. */
function variantsAt(plan: RoofPlan, level: number): RoofVariant[] {
  const v = variantAt(plan, level);
  if (level < MAX_TRIM_LEVEL) return [v];
  const hip: RoofVariant = { plan: { base: "hip", turrets: 0, tower: null }, opts: { merlons: false } };
  return plan.base === "hip" ? [v] : [v, hip];
}

export type RoofBuildingGeometry = RoofBuildingInput & { variant: number; inside?: (p: Point) => boolean };

/** Draws one building at one variant into the two meshes. The caller sets the tints first. */
export function drawRoof(
  coarse: RoofMesh, detail: RoofMesh, b: RoofBuildingGeometry, v: RoofVariant,
  onBase?: (style: RoofPlan["base"]) => void,
): void {
  addGothicRoof(
    coarse, { ring: b.ring, height: b.height, plan: v.plan, variant: b.variant },
    { ...v.opts, detail, ...(b.inside ? { inside: b.inside } : {}), ...(onBase ? { onBase } : {}) },
  );
}

export type Picked = { variant: RoofVariant; coarse: number; detail: number; style: RoofPlan["base"] | null };

/** The cheapest variant at a level, with its triangle counts and the base style it drew. */
export function pickVariant(b: RoofBuildingGeometry, plan: RoofPlan, level: number): Picked {
  let best: Picked | null = null;
  for (const variant of variantsAt(plan, level)) {
    const c = createCountingMesh();
    const d = createCountingMesh();
    let style: RoofPlan["base"] | null = null;
    drawRoof(c, d, b, variant, (s) => { style = s; });
    const cand: Picked = { variant, coarse: c.triangles(), detail: d.triangles(), style };
    if (!best || cand.coarse + cand.detail < best.coarse + best.detail) best = cand;
  }
  return best as Picked;
}

/**
 * What a variant draws, as a key. Merlon options only matter when the base came out as a parapet, so levels that
 * differ only in merlons (or in a second turret or tower the plan does not have) share one drawing.
 */
function drawKey(v: RoofVariant, baseStyle: RoofPlan["base"] | null): string {
  const merlons = baseStyle === "parapet" ? `${v.opts.merlons !== false}|${v.opts.merlonSpacing ?? 0}` : "-";
  return `${v.plan.turrets}|${v.plan.tower ?? "none"}|${merlons}`;
}

export type TrimResult = {
  /** Trim level per input building, in input order. */
  levels: number[];
  /** The variant to draw per building. */
  variants: RoofVariant[];
  coarse: number;
  detail: number;
  /** False only when even the minimum roofs exceed the allowance. */
  fits: boolean;
};

/**
 * Fits `buildings` (with their `plans`) to `allowance` total feature triangles and, when finite, `coarseCap`
 * coarse triangles. Never removes the roof itself.
 */
export function fitRoofs(
  buildings: readonly RoofBuildingGeometry[], plans: readonly RoofPlan[], seed: number,
  allowance: number, coarseCap = Infinity,
): TrimResult {
  const n = buildings.length;
  const order = buildings
    .map((b, i) => ({ i, h: hash32(seed | 0, b.id) }))
    .sort((a, b) => b.h - a.h || a.i - b.i)
    .map((o) => o.i);
  const table: (Picked[] | null)[] = Array.from({ length: MAX_TRIM_LEVEL + 1 }, () => null);
  // Per building: the counts of every distinct drawing seen so far (levels 0 to 4), by `drawKey`.
  const seen = buildings.map(() => new Map<string, Picked>());
  const pick = (level: number, k: number): Picked => {
    const b = buildings[k] as RoofBuildingGeometry;
    const plan = plans[k] as RoofPlan;
    if (level === 0) {
      const p = pickVariant(b, plan, 0);
      seen[k]!.set(drawKey(p.variant, p.style), p);
      return p;
    }
    if (level >= MAX_TRIM_LEVEL) return pickVariant(b, plan, level);
    const base0 = at(0, k).style; // level 0 is filled first (`ok(0)` runs before any other level)
    const variant = variantAt(plan, level);
    const key = drawKey(variant, base0);
    const hit = seen[k]!.get(key);
    if (hit) return { variant, coarse: hit.coarse, detail: hit.detail, style: hit.style };
    const p = pickVariant(b, plan, level);
    seen[k]!.set(key, p);
    return p;
  };
  const at = (level: number, i: number): Picked => {
    let t = table[level];
    if (!t) {
      t = buildings.map((_, k) => pick(level, k));
      table[level] = t;
    }
    return t[i] as Picked;
  };
  const levelsAt = (t: number): number[] => {
    const levels = new Array<number>(n).fill(0);
    const step = Math.min(MAX_TRIM_LEVEL, n === 0 ? 0 : Math.floor(t / n));
    const k = step >= MAX_TRIM_LEVEL ? 0 : t - step * n;
    order.forEach((i, p) => {
      levels[i] = step >= MAX_TRIM_LEVEL ? MAX_TRIM_LEVEL : p < k ? step + 1 : step;
    });
    return levels;
  };
  const totals = (levels: readonly number[]) => {
    let coarse = 0;
    let detail = 0;
    levels.forEach((l, i) => {
      const e = at(l, i);
      coarse += e.coarse;
      detail += e.detail;
    });
    return { coarse, detail };
  };
  const ok = (t: number): boolean => {
    const s = totals(levelsAt(t));
    return s.coarse + s.detail <= allowance && s.coarse <= coarseCap;
  };
  const end = MAX_TRIM_LEVEL * n;
  let t = 0;
  if (!ok(0)) {
    let lo = 0;
    let hi = end;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (ok(mid)) hi = mid;
      else lo = mid + 1;
    }
    t = lo;
    // The counts are monotone per building except in odd shapes; walk on if the search landed on a misfit.
    while (t < end && !ok(t)) t++;
  }
  const levels = levelsAt(t);
  const s = totals(levels);
  return {
    levels,
    variants: levels.map((l, i) => at(l, i).variant),
    coarse: s.coarse,
    detail: s.detail,
    fits: s.coarse + s.detail <= allowance && s.coarse <= coarseCap,
  };
}
