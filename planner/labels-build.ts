// Builds Junction labels from named ways. Pure: no I/O, no clock, no randomness.
import type { LabelLookup } from "./monster-types";

/** A named street from the preset names file. Points are in the Local_Plane, metres. */
export type NamedWay = { name: string; points: readonly (readonly [number, number])[] };

/** Preset names file shape (`maze/presets/<id>.names.json`). */
export type NamesFile = { neighbourhoodId: string; ways: readonly NamedWay[] };

/** A way point within this distance of a Junction counts as a street at that Junction. */
export const LABEL_RADIUS_M = 12;

type JunctionLike = { id: number; x: number; y: number };

function compareNames(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0; // code-unit order, independent of locale
}

/**
 * For each Junction, collects the distinct names of ways with a point within 12 m, sorted
 * alphabetically. One name gives `A`, two or more give `A & B` (the first two), none gives no entry.
 */
export function buildJunctionLabels(
  maze: { readonly junctions: readonly JunctionLike[] },
  namedWays: readonly NamedWay[],
): LabelLookup {
  const labels = new Map<number, string>();
  const r2 = LABEL_RADIUS_M * LABEL_RADIUS_M;
  for (const j of maze.junctions) {
    const names = new Set<string>();
    for (const way of namedWays) {
      const name = way.name.trim();
      if (name === "" || names.has(name)) continue;
      for (const p of way.points) {
        const dx = p[0] - j.x;
        const dy = p[1] - j.y;
        if (dx * dx + dy * dy <= r2) {
          names.add(name);
          break;
        }
      }
    }
    if (names.size === 0) continue;
    const sorted = [...names].sort(compareNames);
    const first = sorted[0] as string;
    labels.set(j.id, sorted.length === 1 ? first : `${first} & ${sorted[1] as string}`);
  }
  return labels;
}
