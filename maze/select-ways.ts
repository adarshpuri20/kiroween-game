import type { OsmWay } from "./types";

// Highway values kept as Corridors (Requirement 3). `service` is handled separately.
const KEPT_HIGHWAYS: ReadonlySet<string> = new Set([
  "residential",
  "tertiary",
  "secondary",
  "primary",
  "unclassified",
  "living_street",
  "pedestrian",
]);

function tag(way: OsmWay, key: string): string | undefined {
  const value = way.tags?.[key];
  return typeof value === "string" ? value : undefined;
}

/** True when the way is a public drivable or walkable street. */
function isKept(way: OsmWay): boolean {
  if (tag(way, "area") === "yes") return false;
  const access = tag(way, "access");
  if (access === "private" || access === "no") return false;
  const highway = tag(way, "highway");
  if (highway === undefined) return false;
  if (KEPT_HIGHWAYS.has(highway)) return true;
  if (highway === "service") {
    const name = tag(way, "name");
    return name !== undefined && name.length > 0;
  }
  return false;
}

/**
 * Applies the keep rule. `kept` is sorted by way ID; the input is never mutated.
 * `waysKept + waysExcluded` equals the input length.
 */
export function selectWays(ways: readonly OsmWay[]): {
  kept: OsmWay[];
  waysKept: number;
  waysExcluded: number;
} {
  const kept = ways.filter(isKept); // filter returns a new array, so sorting it is safe
  kept.sort((a, b) => a.id - b.id);
  return { kept, waysKept: kept.length, waysExcluded: ways.length - kept.length };
}
