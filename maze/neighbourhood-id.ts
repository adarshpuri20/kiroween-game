import type { Bbox } from "./types";

/** Writes one Bbox value with exactly 5 decimals; a value that rounds to -0.00000 is written 0.00000. */
function fmt(v: number): string {
  const s = v.toFixed(5);
  return s === "-0.00000" ? "0.00000" : s;
}

/** Stable neighbourhood identifier: `{shortName}:{south}:{west}:{north}:{east}`. */
export function neighbourhoodId(shortName: string, bbox: Bbox): string {
  return `${shortName}:${fmt(bbox.south)}:${fmt(bbox.west)}:${fmt(bbox.north)}:${fmt(bbox.east)}`;
}
