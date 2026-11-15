/**
 * Roof meshes (visual-city-shape task 8.2, visual-gothic-tracking task 5.3, Requirements 4.9, 4.10, 4.14).
 * Pure and deterministic. Input rings are Local_Plane metres, output is Scene_Space (x east, y up, z = -y).
 * `buildRoofSet` returns two merged buffer sets: `coarse` (flat caps plus the roof volumes, drawn in the shadow
 * pass) and `detail` (merlons, pinnacles, belfry posts; colour pass only). Both carry `uv`, `bid` (index of the
 * building in the input list) and `edge`. The feature triangles are fitted to the tier allowance (roof-trim.ts).
 */
import { hash32 } from "../prng";
import type { QualityTier } from "../quality/tier-selector";
import type { Detail } from "./budget-model";
import { buildingBaseColour } from "./facade";
import type { BuildingInput, FacadeLevel } from "./facade";
import { cleanRing, planTop, prepareRing } from "./facade-ring";
import { createRoofMesh } from "./roof-mesh";
import type { RoofFeatureBuffers } from "./roof-mesh";
import { roofRise } from "./roof-rise";
import { planRoofs } from "./roof-style";
import { ROOF_ALLOWANCE, ROOF_COARSE_SHARE, drawRoof, fitRoofs } from "./roof-trim";
import type { TrimResult } from "./roof-trim";
import { distanceToSegment, pointInRing, ringArea, signedArea } from "./ring";
import { triangulateRing } from "./ring-triangulate";
import type { Point, Ring } from "./ring";

export type RoofBuffers = {
  positions: Float32Array;
  normals: Float32Array;
  /** Linear RGB, lighter than the wall top of the same building. */
  colors: Float32Array;
  indices: Uint32Array;
  /** Metres divided by 2. */
  uv: Float32Array;
  /** Building index (position in the input list), one float per vertex. */
  bid: Float32Array;
  /** 1 on silhouette vertices. */
  edge: Float32Array;
};

export type RoofSet = {
  coarse: RoofBuffers;
  detail: RoofBuffers;
  /** Feature triangles (caps excluded) and whether the allowance was met. */
  stats: { coarseTriangles: number; detailTriangles: number; allowance: number; fits: boolean };
  /** Roof rise above the wall top per input building (m), 0 for skipped buildings. Input to the occluder index. */
  rises: number[];
};

// Band B (task 13.1): an up-facing roof is lit about 1.5 times brighter than a south wall, so the
// factors stay small to keep every roof vertex inside the roof band (0.08 to 0.18) for walls at 0.08 to 0.16.
export const CAP_FACTOR = 1.08;
export const CAP_FACTOR_F1 = 1.14;
export const EDGE_FACTOR = 1.18;

export { triangulateRing };

/** Merged roof caps (and the F0 edge rings) at height `building.height`. */
export function buildRoofCaps(buildings: readonly BuildingInput[], seed: number, level: FacadeLevel): RoofBuffers {
  const pos: number[] = [];
  const col: number[] = [];
  const uv: number[] = [];
  const bid: number[] = [];
  const edge: number[] = [];
  const idx: number[] = [];
  const addRing = (
    ring: readonly Point[], y: number, rgb: readonly [number, number, number], f: number, id: number, e: number,
  ): number => {
    const first = pos.length / 3;
    for (const p of ring) {
      pos.push(p[0], y, -p[1]);
      col.push(Math.min(1, rgb[0] * f), Math.min(1, rgb[1] * f), Math.min(1, rgb[2] * f));
      uv.push(p[0] / 2, -p[1] / 2);
      bid.push(id);
      edge.push(e);
    }
    return first;
  };
  buildings.forEach((b, id) => {
    const ring = cleanRing(b.ring);
    if (ring.length < 3 || signedArea(ring) < 1e-3 || !(b.height > 0)) return;
    const pr = prepareRing(ring, level !== 2);
    const top = planTop(pr, level);
    const base = buildingBaseColour(seed, b.id);
    const capFactor = level === 1 ? CAP_FACTOR_F1 : CAP_FACTOR;
    const capFirst = addRing(top.cap, b.height, base, capFactor, id, top.inner ? 0 : 1);
    for (const t of triangulateRing(top.cap)) idx.push(capFirst + t);
    if (top.inner) {
      const m = top.outer.length;
      const o = addRing(top.outer, b.height, base, EDGE_FACTOR, id, 1);
      const n = addRing(top.inner, b.height, base, EDGE_FACTOR, id, 0);
      for (let k = 0; k < m; k++) {
        const k1 = (k + 1) % m;
        idx.push(o + k, o + k1, n + k1, o + k, n + k1, n + k);
      }
    }
  });
  const normals = new Float32Array(pos.length);
  for (let i = 1; i < normals.length; i += 3) normals[i] = 1;
  return {
    positions: Float32Array.from(pos),
    normals,
    colors: Float32Array.from(col),
    indices: Uint32Array.from(idx),
    uv: Float32Array.from(uv),
    bid: Float32Array.from(bid),
    edge: Float32Array.from(edge),
  };
}

function concat(a: RoofBuffers, f: RoofFeatureBuffers): RoofBuffers {
  const base = a.positions.length / 3;
  const join = (x: Float32Array, y: Float32Array): Float32Array => {
    const out = new Float32Array(x.length + y.length);
    out.set(x, 0);
    out.set(y, x.length);
    return out;
  };
  const indices = new Uint32Array(a.indices.length + f.indices.length);
  indices.set(a.indices, 0);
  for (let i = 0; i < f.indices.length; i++) indices[a.indices.length + i] = base + (f.indices[i] as number);
  return {
    positions: join(a.positions, f.positions),
    normals: join(a.normals, f.normals),
    colors: join(a.colors, f.colors),
    indices,
    uv: join(a.uv, f.uv),
    bid: join(a.bid, f.bid),
    edge: join(a.edge, f.edge),
  };
}

const EMPTY: RoofFeatureBuffers = {
  positions: new Float32Array(0), normals: new Float32Array(0), colors: new Float32Array(0), uv: new Float32Array(0),
  bid: new Float32Array(0), edge: new Float32Array(0), indices: new Uint32Array(0),
};

/**
 * The two roof meshes for a tier. `detail.roofCoarseShare` (default 40%) caps the coarse feature triangles at
 * High and Medium; Low has no shadow pass, so only the total allowance applies.
 */
export function buildRoofSet(
  buildings: readonly BuildingInput[], seed: number, detail: Detail, tier: QualityTier,
  /** Slab outline in scene [x, z]. Merlons stay inside it grown by `OUTLINE_GROW_M`. */
  outline: Ring | null = null,
): RoofSet {
  const inside = outline && outline.length >= 3 ? insidePredicate(outline) : undefined;
  const caps = buildRoofCaps(buildings, seed, detail.facade);
  const valid = buildings.map((b) => {
    const ring = cleanRing(b.ring);
    return ring.length >= 3 && ringArea(ring) >= 1e-3 && b.height > 0;
  });
  const geo = buildings.map((b, i) => ({
    id: b.id, ring: cleanRing(b.ring), height: b.height, variant: hash32(seed | 0, b.id), i,
    ...(inside ? { inside } : {}),
  }));
  const active = geo.filter((_, i) => valid[i]);
  const plans = planRoofs(active.map((b) => ({ id: b.id, ring: b.ring, height: b.height })), seed);
  const allowance = ROOF_ALLOWANCE[tier];
  const share = detail.roofCoarseShare ?? ROOF_COARSE_SHARE;
  const trim: TrimResult = fitRoofs(active, plans, seed, allowance, tier === "low" ? Infinity : Math.floor(allowance * share));
  const coarse = createRoofMesh();
  const fine = createRoofMesh();
  const rises = new Array<number>(buildings.length).fill(0);
  active.forEach((b, k) => {
    const base = buildingBaseColour(seed, b.id);
    coarse.setTint(base, b.i);
    fine.setTint(base, b.i);
    drawRoof(coarse, fine, b, trim.variants[k]!);
    rises[b.i] = roofRise(trim.variants[k]!.plan);
  });
  const c = coarse.triangles() > 0 ? coarse.build() : EMPTY;
  const d = fine.triangles() > 0 ? fine.build() : EMPTY;
  return {
    coarse: concat(caps, c),
    detail: concat(emptyBuffers(), d),
    stats: { coarseTriangles: trim.coarse, detailTriangles: trim.detail, allowance, fits: trim.fits },
    rises,
  };
}

/** Merlons may sit this close outside the slab outline (a bit less than the F3 test's grow width). */
export const OUTLINE_GROW_M = 0.3;

/** Local_Plane point test against a scene-space outline (z = -y). */
function insidePredicate(outline: Ring): (p: Point) => boolean {
  const exact = (q: Point): boolean => {
    if (pointInRing(q, outline)) return true;
    for (let i = 0; i < outline.length; i++) {
      if (distanceToSegment(q, outline[i] as Point, outline[(i + 1) % outline.length] as Point) <= OUTLINE_GROW_M) return true;
    }
    return false;
  };
  // Grid cells that no outline edge comes within OUTLINE_GROW_M of have one constant answer (inside or
  // outside the outline, no boundary band), found once with the exact test at the cell centre. Other cells,
  // and points off the grid, use the exact test. The answers equal `exact` everywhere.
  const CELL = 8;
  const pad = OUTLINE_GROW_M + 1e-6;
  let minX = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxZ = -Infinity;
  for (const p of outline) {
    minX = Math.min(minX, p[0]);
    maxX = Math.max(maxX, p[0]);
    minZ = Math.min(minZ, p[1]);
    maxZ = Math.max(maxZ, p[1]);
  }
  const nx = Math.max(1, Math.ceil((maxX - minX) / CELL));
  const nz = Math.max(1, Math.ceil((maxZ - minZ) / CELL));
  const near = new Uint8Array(nx * nz);
  const cellOf = (v: number, lo: number, n: number): number => Math.min(n - 1, Math.max(0, Math.floor((v - lo) / CELL)));
  for (let i = 0; i < outline.length; i++) {
    const a = outline[i] as Point;
    const b = outline[(i + 1) % outline.length] as Point;
    const i0 = cellOf(Math.min(a[0], b[0]) - pad, minX, nx);
    const i1 = cellOf(Math.max(a[0], b[0]) + pad, minX, nx);
    const j0 = cellOf(Math.min(a[1], b[1]) - pad, minZ, nz);
    const j1 = cellOf(Math.max(a[1], b[1]) + pad, minZ, nz);
    for (let j = j0; j <= j1; j++) for (let k = i0; k <= i1; k++) near[j * nx + k] = 1;
  }
  const memo = new Int8Array(nx * nz); // 0 unknown, 1 inside, 2 outside
  return (p) => {
    const qx = p[0];
    const qz = -p[1];
    if (qx >= minX && qx <= maxX && qz >= minZ && qz <= maxZ) {
      const c = cellOf(qz, minZ, nz) * nx + cellOf(qx, minX, nx);
      if (near[c] === 0) {
        let m = memo[c] as number;
        if (m === 0) {
          const ci = c % nx;
          const cj = (c - ci) / nx;
          m = pointInRing([minX + (ci + 0.5) * CELL, minZ + (cj + 0.5) * CELL], outline) ? 1 : 2;
          memo[c] = m;
        }
        return m === 1;
      }
    }
    return exact([qx, qz]);
  };
}

function emptyBuffers(): RoofBuffers {
  return {
    positions: new Float32Array(0), normals: new Float32Array(0), colors: new Float32Array(0),
    indices: new Uint32Array(0), uv: new Float32Array(0), bid: new Float32Array(0), edge: new Float32Array(0),
  };
}

/** The occluder roofs: cap only, at the simplest level. */
export function buildRoofsLow(buildings: readonly BuildingInput[], seed: number): RoofBuffers {
  return buildRoofCaps(buildings, seed, 2);
}
