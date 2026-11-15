/**
 * Roof caps (visual-city-shape task 8.2, Requirements 4.1, 4.5, 4.6, 4.8).
 * Pure and deterministic. Input rings are Local_Plane metres, output is Scene_Space (x east, y up, z = -y).
 * Level 0 draws a flat cap plus a lighter edge ring (2 triangles per segment). Levels 1 and 2 draw the cap
 * only, level 1 in a lighter colour. All buildings share one merged buffer set.
 */
import { buildingBaseColour } from "./facade";
import type { BuildingInput, FacadeLevel } from "./facade";
import { cleanRing, planTop, prepareRing } from "./facade-ring";
import { signedArea } from "./ring";
import type { Point } from "./ring";

export type RoofBuffers = {
  positions: Float32Array;
  normals: Float32Array;
  /** Linear RGB, lighter than the wall top of the same building. */
  colors: Float32Array;
  indices: Uint32Array;
};

// Band B (task 13.1): an up-facing roof is lit about 1.5 times brighter than a south wall, so the
// factors stay small to keep every roof vertex inside the roof band (0.08 to 0.18) for walls at 0.08 to 0.16.
export const CAP_FACTOR = 1.08;
export const CAP_FACTOR_F1 = 1.14;
export const EDGE_FACTOR = 1.18;

function cross(o: Point, a: Point, b: Point): number {
  return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
}

function inTriangle(p: Point, a: Point, b: Point, c: Point): boolean {
  return cross(a, b, p) >= -1e-9 && cross(b, c, p) >= -1e-9 && cross(c, a, p) >= -1e-9;
}

/** Ear-clipping triangulation of a simple counter-clockwise ring. Returns triangle vertex indices (ccw). */
export function triangulateRing(points: readonly Point[]): number[] {
  const rest = points.map((_, i) => i);
  const out: number[] = [];
  const P = (i: number): Point => points[i] as Point;
  while (rest.length > 3) {
    let cut = -1;
    for (let k = 0; k < rest.length && cut < 0; k++) {
      const a = rest[(k + rest.length - 1) % rest.length] as number;
      const b = rest[k] as number;
      const c = rest[(k + 1) % rest.length] as number;
      if (cross(P(a), P(b), P(c)) <= 1e-12) continue;
      const blocked = rest.some((i) => i !== a && i !== b && i !== c && inTriangle(P(i), P(a), P(b), P(c)));
      if (!blocked) cut = k;
    }
    if (cut < 0) {
      // Degenerate input: fan the remainder so the cap still closes.
      for (let k = 1; k + 1 < rest.length; k++) out.push(rest[0] as number, rest[k] as number, rest[k + 1] as number);
      return out;
    }
    const a = rest[(cut + rest.length - 1) % rest.length] as number;
    const c = rest[(cut + 1) % rest.length] as number;
    out.push(a, rest[cut] as number, c);
    rest.splice(cut, 1);
  }
  out.push(rest[0] as number, rest[1] as number, rest[2] as number);
  return out;
}

/** Merged roof caps (and the F0 edge rings) at height `building.height`. */
export function buildRoofs(buildings: readonly BuildingInput[], seed: number, level: FacadeLevel): RoofBuffers {
  const pos: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const addRing = (ring: readonly Point[], y: number, rgb: readonly [number, number, number], f: number): number => {
    const first = pos.length / 3;
    for (const p of ring) {
      pos.push(p[0], y, -p[1]);
      col.push(Math.min(1, rgb[0] * f), Math.min(1, rgb[1] * f), Math.min(1, rgb[2] * f));
    }
    return first;
  };
  for (const b of buildings) {
    const ring = cleanRing(b.ring);
    if (ring.length < 3 || signedArea(ring) < 1e-3 || !(b.height > 0)) continue;
    const pr = prepareRing(ring, level !== 2);
    const top = planTop(pr, level);
    const base = buildingBaseColour(seed, b.id);
    const capFactor = level === 1 ? CAP_FACTOR_F1 : CAP_FACTOR;
    const capFirst = addRing(top.cap, b.height, base, capFactor);
    for (const t of triangulateRing(top.cap)) idx.push(capFirst + t);
    if (top.inner) {
      const m = top.outer.length;
      const o = addRing(top.outer, b.height, base, EDGE_FACTOR);
      const n = addRing(top.inner, b.height, base, EDGE_FACTOR);
      for (let k = 0; k < m; k++) {
        const k1 = (k + 1) % m;
        idx.push(o + k, o + k1, n + k1, o + k, n + k1, n + k);
      }
    }
  }
  const normals = new Float32Array(pos.length);
  for (let i = 1; i < normals.length; i += 3) normals[i] = 1;
  return {
    positions: Float32Array.from(pos),
    normals,
    colors: Float32Array.from(col),
    indices: Uint32Array.from(idx),
  };
}

/** The occluder roofs: cap only, at the simplest level. */
export function buildRoofsLow(buildings: readonly BuildingInput[], seed: number): RoofBuffers {
  return buildRoofs(buildings, seed, 2);
}
