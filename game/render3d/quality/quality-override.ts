import type { QualityTier } from "./tier-selector";

/** Reads the last `quality` parameter. Only "high", "medium" and "low" are accepted. */
export function parseQualityOverride(search: string): QualityTier | null {
  const values = new URLSearchParams(search).getAll("quality");
  if (values.length === 0) return null;
  const last = values[values.length - 1];
  return last === "high" || last === "medium" || last === "low" ? last : null;
}
