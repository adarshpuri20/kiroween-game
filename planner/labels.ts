// Junction label lookup. Missing or empty entries fall back to a fixed phrase.
import type { LabelLookup } from "./monster-types";

export const NO_LABEL = "the next junction";

export function labelFor(labels: LabelLookup | undefined, junctionId: number | null | undefined): string {
  if (labels === undefined || junctionId === null || junctionId === undefined) return NO_LABEL;
  const label = labels.get(junctionId);
  return label === undefined || label.trim() === "" ? NO_LABEL : label;
}
