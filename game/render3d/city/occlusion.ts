/**
 * See-through occluders (visual-gothic-tracking task 6.1, Requirements 5.1, 5.6, 5.7).
 * An edge grid over the building rings answers: which buildings does the sight line from a target
 * point to the camera cross below the line's height? The query reads only the camera position, the
 * target points and the static footprints. Pure and deterministic: no Three.js, no randomness, and
 * no Simulation state is read or written. Scene space: x east, z south, y up.
 */
import { MAX_TOTAL_HEIGHT } from "./max-height";
import type { Ring } from "./ring";

/** Edge grid cell size (m). */
export const CELL_M = 16;
/** Height of an Actor's torso target (m). */
export const ACTOR_TARGET_Y = 3;
/** Street samples within this distance (m) of an Actor become targets. */
export const STREET_TARGET_RADIUS_M = 15;

export type Vec3 = { readonly x: number; readonly y: number; readonly z: number };
export type Target = readonly [number, number, number];

export type EdgeGrid = {
  /** Edge endpoints: ax, az, bx, bz per edge. */
  readonly edges: Float64Array;
  /** Building index per edge. */
  readonly owner: Uint32Array;
  /** Cell key to edge ids. */
  readonly cells: ReadonlyMap<number, readonly number[]>;
};
export type OccluderIndex = {
  grid: EdgeGrid;
  /** Wall top plus roof rise per building (m). */
  tops: Float64Array;
  count: number;
};
export type OccluderQuery = {
  pose: { position: Vec3 };
  targets: readonly Target[];
};

/** Numeric cell key (no string allocation in the hot loop). */
export function cellKey(cx: number, cz: number): number {
  return (cx + 8192) * 16384 + (cz + 8192);
}

/** Cells met by the segment (x0, z0) to (x1, z1), in order (Amanatides-Woo walk). */
export function walkCells(x0: number, z0: number, x1: number, z1: number, out: number[] = []): number[] {
  out.length = 0;
  let cx = Math.floor(x0 / CELL_M);
  let cz = Math.floor(z0 / CELL_M);
  const ex = Math.floor(x1 / CELL_M);
  const ez = Math.floor(z1 / CELL_M);
  out.push(cellKey(cx, cz));
  const dx = x1 - x0;
  const dz = z1 - z0;
  const sx = dx > 0 ? 1 : -1;
  const sz = dz > 0 ? 1 : -1;
  let tx = dx === 0 ? Infinity : ((dx > 0 ? (cx + 1) * CELL_M : cx * CELL_M) - x0) / dx;
  let tz = dz === 0 ? Infinity : ((dz > 0 ? (cz + 1) * CELL_M : cz * CELL_M) - z0) / dz;
  const stepX = dx === 0 ? Infinity : (CELL_M / Math.abs(dx));
  const stepZ = dz === 0 ? Infinity : (CELL_M / Math.abs(dz));
  const limit = Math.abs(ex - cx) + Math.abs(ez - cz);
  for (let n = 0; n < limit; n++) {
    if (tx < tz) {
      cx += sx;
      tx += stepX;
    } else {
      cz += sz;
      tz += stepZ;
    }
    out.push(cellKey(cx, cz));
  }
  return out;
}

function addEdge(cells: Map<number, number[]>, id: number, ax: number, az: number, bx: number, bz: number): void {
  const x0 = Math.floor(Math.min(ax, bx) / CELL_M);
  const x1 = Math.floor(Math.max(ax, bx) / CELL_M);
  const z0 = Math.floor(Math.min(az, bz) / CELL_M);
  const z1 = Math.floor(Math.max(az, bz) / CELL_M);
  for (let ix = x0; ix <= x1; ix++) {
    for (let iz = z0; iz <= z1; iz++) {
      const key = cellKey(ix, iz);
      const list = cells.get(key);
      if (list) list.push(id);
      else cells.set(key, [id]);
    }
  }
}

/**
 * Indexes the building rings. `heights[i]` is the wall height of building i; `rises[i]` (optional,
 * default 0) is its roof rise above the wall, so the test uses the top of the roof.
 */
export function buildOccluderIndex(
  rings: readonly Ring[],
  heights: readonly number[],
  rises: readonly number[] = [],
): OccluderIndex {
  let edgeCount = 0;
  for (const r of rings) edgeCount += r.length >= 3 ? r.length : 0;
  const edges = new Float64Array(edgeCount * 4);
  const owner = new Uint32Array(edgeCount);
  const cells = new Map<number, number[]>();
  const tops = new Float64Array(rings.length);
  let id = 0;
  for (let b = 0; b < rings.length; b++) {
    tops[b] = (heights[b] ?? 0) + (rises[b] ?? 0);
    const ring = rings[b] as Ring;
    if (ring.length < 3) continue;
    for (let i = 0; i < ring.length; i++) {
      const p = ring[i] as readonly [number, number];
      const q = ring[(i + 1) % ring.length] as readonly [number, number];
      edges[id * 4] = p[0];
      edges[id * 4 + 1] = p[1];
      edges[id * 4 + 2] = q[0];
      edges[id * 4 + 3] = q[1];
      owner[id] = b;
      addEdge(cells, id, p[0], p[1], q[0], q[1]);
      id++;
    }
  }
  return { grid: { edges, owner, cells }, tops, count: rings.length };
}

/** Targets for the sight-line query: each Actor at torso height, plus street samples within 15 m at y = 0. */
export function occluderTargets(
  actors: readonly (readonly [number, number])[],
  street: readonly (readonly [number, number])[],
): Target[] {
  const out: Target[] = [];
  const r2 = STREET_TARGET_RADIUS_M * STREET_TARGET_RADIUS_M;
  const seen = new Set<number>();
  for (const a of actors) {
    out.push([a[0], ACTOR_TARGET_Y, a[1]]);
    for (let i = 0; i < street.length; i++) {
      if (seen.has(i)) continue;
      const s = street[i] as readonly [number, number];
      if ((s[0] - a[0]) ** 2 + (s[1] - a[1]) ** 2 <= r2) {
        seen.add(i);
        out.push([s[0], 0, s[1]]);
      }
    }
  }
  return out;
}

/**
 * One byte per building: 1 when some target's sight line to the camera crosses one of the building's
 * ring edges below the building top (wall height plus roof rise). Returns all zeros when the camera is at
 * or below the ground. Only the part of each line below the tallest possible roof is walked.
 */
export function findOccluders(index: OccluderIndex, q: OccluderQuery): Uint8Array {
  const out = new Uint8Array(index.count);
  const cam = q.pose.position;
  if (!(cam.y > 0)) return out;
  const { edges, owner, cells } = index.grid;
  const stamp = new Int32Array(owner.length);
  let tag = 0;
  const walked: number[] = [];
  for (const t of q.targets) {
    const dx = cam.x - t[0];
    const dz = cam.z - t[2];
    const dy = cam.y - t[1];
    if (dx === 0 && dz === 0) continue;
    const tEnd = dy > 0 ? Math.min(1, Math.max(0, (MAX_TOTAL_HEIGHT - t[1]) / dy)) : 1;
    if (tEnd <= 0) continue;
    const x1 = t[0] + dx * tEnd;
    const z1 = t[2] + dz * tEnd;
    tag++;
    walkCells(t[0], t[2], x1, z1, walked);
    for (const key of walked) {
      const list = cells.get(key);
      if (!list) continue;
      for (const e of list) {
        if (stamp[e] === tag) continue;
        stamp[e] = tag;
        const b = owner[e] as number;
        if (out[b] === 1) continue;
        const ax = edges[e * 4] as number;
        const az = edges[e * 4 + 1] as number;
        const ex = (edges[e * 4 + 2] as number) - ax;
        const ez = (edges[e * 4 + 3] as number) - az;
        // Solve t + s * d = a + u * e on the horizontal plane (s along the sight line, u along the edge).
        const den = dx * ez - dz * ex;
        if (den === 0) continue;
        const px = ax - t[0];
        const pz = az - t[2];
        const s = (px * ez - pz * ex) / den;
        const u = (px * dz - pz * dx) / den;
        if (s < 0 || s > tEnd || u < 0 || u >= 1) continue;
        if (t[1] + s * dy < (index.tops[b] as number)) out[b] = 1;
      }
    }
  }
  return out;
}
