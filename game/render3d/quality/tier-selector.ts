export type QualityTier = "high" | "medium" | "low";

export const TIER_HIGH_MAX_MS = 14;
export const TIER_MEDIUM_MAX_MS = 22;
export const MIN_PROBE_FRAMES = 10;

/** Percentile 95 by the nearest-rank rule on an ascending sorted list. Empty list gives 0. */
export function percentile95(sorted: readonly number[]): number {
  const n = sorted.length;
  if (n === 0) return 0;
  const rank = Math.ceil(0.95 * n);
  return sorted[Math.min(n, Math.max(1, rank)) - 1]!;
}

/** Pure. Fewer than MIN_PROBE_FRAMES samples gives "medium". Does not modify the input. */
export function selectTier(frameCostsMs: readonly number[]): QualityTier {
  if (frameCostsMs.length < MIN_PROBE_FRAMES) return "medium";
  const sorted = [...frameCostsMs].sort((a, b) => a - b);
  const p95 = percentile95(sorted);
  if (p95 <= TIER_HIGH_MAX_MS) return "high";
  if (p95 <= TIER_MEDIUM_MAX_MS) return "medium";
  return "low";
}
