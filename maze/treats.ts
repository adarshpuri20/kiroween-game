import { round3, toMm } from "./projection";
import type { Treat } from "./types";

/** A Corridor as seen by treat placement: its ID and length (metres, already round3). */
export type TreatCorridor = { id: string; length: number };

const MM_EPSILON = 1e-6;

/** True when `v` metres is a whole number of millimetres, up to floating-point noise. */
function isWholeMm(v: number): boolean {
  const mm = v * 1000;
  return Math.abs(mm - Math.round(mm)) < MM_EPSILON;
}

/**
 * Treat distances (metres, round3) along one Corridor of length `length` with spacing `spacing`.
 * No Treats when `length <= spacing`. Otherwise n = floor(L / S), first distance
 * (L - (n - 1) * S) / 2, step S. Whole-millimetre inputs use integer arithmetic so that
 * floor(L / S) cannot drift (for example 0.3 / 0.1).
 * Returns an ascending array. Requirements 8.1 to 8.7.
 */
export function treatDistances(length: number, spacing: number): number[] {
  if (!(length > spacing) || !(spacing > 0) || !Number.isFinite(length)) return [];

  if (isWholeMm(length) && isWholeMm(spacing)) {
    const lMm = toMm(length);
    const sMm = toMm(spacing);
    if (sMm > 0 && lMm > sMm) {
      const n = Math.floor(lMm / sMm);
      const firstMm = (lMm - (n - 1) * sMm) / 2;
      const out: number[] = [];
      for (let k = 0; k < n; k++) out.push(round3((firstMm + k * sMm) / 1000));
      return out;
    }
  }

  const n = Math.floor(length / spacing);
  const first = (length - (n - 1) * spacing) / 2;
  const out: number[] = [];
  for (let k = 0; k < n; k++) out.push(round3(first + k * spacing));
  return out;
}

/** Plain UTF-16 code unit comparison. */
function compareIds(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * Places Treats on every Corridor and returns them sorted by Corridor_ID
 * (UTF-16 order), then by distance. Corridors whose ID is in `skip` get no Treats.
 */
export function placeTreats(
  corridors: readonly TreatCorridor[],
  spacing: number,
  skip?: ReadonlySet<string>,
): Treat[] {
  const treats: Treat[] = [];
  for (const c of corridors) {
    if (skip?.has(c.id)) continue;
    for (const distance of treatDistances(c.length, spacing)) {
      treats.push({ corridorId: c.id, distance });
    }
  }
  treats.sort((a, b) => compareIds(a.corridorId, b.corridorId) || a.distance - b.distance);
  return treats;
}
