// Environment geometry helpers for the bake. Pure: no Three.js, no I/O, no Math.random.
//  - subdivideForBake: splits long triangle edges, but only inside the zones that carry a gradient.
//  - bevelFootprint (in bevel-footprint.ts, re-exported here): a prism with chamfered vertical
//    corners and roof edge, smooth normals.
import { BAKE } from "./bake-lighting";

export type Pt2 = { x: number; z: number };
export type Rect = { x0: number; z0: number; x1: number; z1: number };
/** Lamp points and building footprint rectangles (xz plane, metres). */
export type BakeZones = { lamps: readonly Pt2[]; rects: readonly Rect[] };
export type RefinedMesh = { positions: Float32Array; indices: Uint32Array };

const GRID_M = 8;
const KEY = 2 ** 26;
const MAX_PASSES = 32;

/**
 * Zone boxes (broad phase): a lamp zone is a circle of POOL_RADIUS_M (the pool is 0 beyond it),
 * a footprint zone is the rectangle grown by AO_RADIUS_M. Lamp boxes come first, then footprints.
 */
export function zoneBoxes(zones: BakeZones): Rect[] {
  const lr = BAKE.POOL_RADIUS_M;
  const ar = BAKE.AO_RADIUS_M;
  const out: Rect[] = [];
  for (const l of zones.lamps) out.push({ x0: l.x - lr, z0: l.z - lr, x1: l.x + lr, z1: l.z + lr });
  for (const r of zones.rects) out.push({ x0: r.x0 - ar, z0: r.z0 - ar, x1: r.x1 + ar, z1: r.z1 + ar });
  return out;
}

type Tri = readonly [number, number, number, number, number, number];

function distPointSegment(px: number, pz: number, ax: number, az: number, bx: number, bz: number): number {
  const dx = bx - ax;
  const dz = bz - az;
  const l2 = dx * dx + dz * dz;
  const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / l2));
  return Math.hypot(px - (ax + t * dx), pz - (az + t * dz));
}

/** Exact triangle versus circle overlap in the xz plane. */
function triHitsCircle(t: Tri, px: number, pz: number, r: number): boolean {
  for (let k = 0; k < 3; k++) {
    const a = k * 2;
    const b = ((k + 1) % 3) * 2;
    if (distPointSegment(px, pz, t[a]!, t[a + 1]!, t[b]!, t[b + 1]!) <= r) return true;
  }
  const s = (ax: number, az: number, bx: number, bz: number): number => (bx - ax) * (pz - az) - (bz - az) * (px - ax);
  const d0 = s(t[0], t[1], t[2], t[3]);
  const d1 = s(t[2], t[3], t[4], t[5]);
  const d2 = s(t[4], t[5], t[0], t[1]);
  return (d0 >= 0 && d1 >= 0 && d2 >= 0) || (d0 <= 0 && d1 <= 0 && d2 <= 0);
}

/** Exact triangle versus box overlap (separating axes along the three edge normals; box axes are done by the caller). */
function triHitsBox(t: Tri, b: Rect): boolean {
  const cx = [b.x0, b.x1, b.x1, b.x0];
  const cz = [b.z0, b.z0, b.z1, b.z1];
  for (let k = 0; k < 3; k++) {
    const a = k * 2;
    const e = ((k + 1) % 3) * 2;
    const nx = -(t[e + 1]! - t[a + 1]!);
    const nz = t[e]! - t[a]!;
    let tMin = Infinity;
    let tMax = -Infinity;
    for (let v = 0; v < 3; v++) {
      const d = nx * t[v * 2]! + nz * t[v * 2 + 1]!;
      tMin = Math.min(tMin, d);
      tMax = Math.max(tMax, d);
    }
    let bMin = Infinity;
    let bMax = -Infinity;
    for (let v = 0; v < 4; v++) {
      const d = nx * cx[v]! + nz * cz[v]!;
      bMin = Math.min(bMin, d);
      bMax = Math.max(bMax, d);
    }
    if (tMax < bMin || bMax < tMin) return false;
  }
  return true;
}

/** True when the triangle touches any zone (lamp circle or grown footprint box). Uniform grid, fixed build order. */
function zoneIndex(boxes: readonly Rect[], lampCount: number): (t: Tri) => boolean {
  if (boxes.length === 0) return () => false;
  let minX = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxZ = -Infinity;
  for (const b of boxes) {
    minX = Math.min(minX, b.x0);
    minZ = Math.min(minZ, b.z0);
    maxX = Math.max(maxX, b.x1);
    maxZ = Math.max(maxZ, b.z1);
  }
  const cols = Math.floor((maxX - minX) / GRID_M) + 1;
  const rows = Math.floor((maxZ - minZ) / GRID_M) + 1;
  const cells: number[][] = Array.from({ length: cols * rows }, () => []);
  boxes.forEach((b, i) => {
    const c1 = Math.floor((b.x1 - minX) / GRID_M);
    const r1 = Math.floor((b.z1 - minZ) / GRID_M);
    for (let r = Math.floor((b.z0 - minZ) / GRID_M); r <= r1; r++) {
      for (let c = Math.floor((b.x0 - minX) / GRID_M); c <= c1; c++) (cells[r * cols + c] as number[]).push(i);
    }
  });
  return (t) => {
    const x0 = Math.min(t[0], t[2], t[4]);
    const x1 = Math.max(t[0], t[2], t[4]);
    const z0 = Math.min(t[1], t[3], t[5]);
    const z1 = Math.max(t[1], t[3], t[5]);
    const c0 = Math.max(0, Math.floor((x0 - minX) / GRID_M));
    const c1 = Math.min(cols - 1, Math.floor((x1 - minX) / GRID_M));
    const r0 = Math.max(0, Math.floor((z0 - minZ) / GRID_M));
    const r1 = Math.min(rows - 1, Math.floor((z1 - minZ) / GRID_M));
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        for (const i of cells[r * cols + c] as number[]) {
          const b = boxes[i] as Rect;
          if (!(x0 <= b.x1 && x1 >= b.x0 && z0 <= b.z1 && z1 >= b.z0)) continue;
          if (i < lampCount ? triHitsCircle(t, (b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2, BAKE.POOL_RADIUS_M) : triHitsBox(t, b)) return true;
        }
      }
    }
    return false;
  };
}

const edgeKey = (a: number, b: number): number => (a < b ? a * KEY + b : b * KEY + a);

/**
 * Splits triangles that have an edge longer than `maxEdgeM`, only where the triangle touches a
 * zone. Splits are per edge, so neighbouring triangles agree and no T-junction is left. Far
 * triangles stay coarse. Input and output are positions plus an index list; callers recompute normals.
 */
export function subdivideForBake(
  positions: ArrayLike<number>,
  indices: ArrayLike<number>,
  maxEdgeM: number,
  zones: BakeZones,
): RefinedMesh {
  const pos: number[] = Array.from(positions);
  let idx: number[] = Array.from(indices);
  const inZone = zoneIndex(zoneBoxes(zones), zones.lamps.length);
  const len = (a: number, b: number): number =>
    Math.hypot(
      (pos[a * 3] as number) - (pos[b * 3] as number),
      (pos[a * 3 + 1] as number) - (pos[b * 3 + 1] as number),
      (pos[a * 3 + 2] as number) - (pos[b * 3 + 2] as number),
    );
  for (let pass = 0; pass < MAX_PASSES; pass++) {
    const flagged = new Set<number>();
    for (let t = 0; t < idx.length; t += 3) {
      const a = idx[t] as number;
      const b = idx[t + 1] as number;
      const c = idx[t + 2] as number;
      const long = [len(a, b) > maxEdgeM, len(b, c) > maxEdgeM, len(c, a) > maxEdgeM];
      if (!long[0] && !long[1] && !long[2]) continue;
      const tri = [pos[a * 3], pos[a * 3 + 2], pos[b * 3], pos[b * 3 + 2], pos[c * 3], pos[c * 3 + 2]] as unknown as Tri;
      if (!inZone(tri)) continue;
      if (long[0]) flagged.add(edgeKey(a, b));
      if (long[1]) flagged.add(edgeKey(b, c));
      if (long[2]) flagged.add(edgeKey(c, a));
    }
    if (flagged.size === 0) break;
    const mids = new Map<number, number>();
    const mid = (a: number, b: number): number => {
      const k = edgeKey(a, b);
      let m = mids.get(k);
      if (m === undefined) {
        const lo = Math.min(a, b);
        const hi = Math.max(a, b);
        m = pos.length / 3;
        for (let i = 0; i < 3; i++) pos.push(((pos[lo * 3 + i] as number) + (pos[hi * 3 + i] as number)) / 2);
        mids.set(k, m);
      }
      return m;
    };
    const next: number[] = [];
    for (let t = 0; t < idx.length; t += 3) {
      const a = idx[t] as number;
      const b = idx[t + 1] as number;
      const c = idx[t + 2] as number;
      const f = [flagged.has(edgeKey(a, b)), flagged.has(edgeKey(b, c)), flagged.has(edgeKey(c, a))];
      const count = (f[0] ? 1 : 0) + (f[1] ? 1 : 0) + (f[2] ? 1 : 0);
      if (count === 0) next.push(a, b, c);
      else if (count === 3) {
        const ab = mid(a, b);
        const bc = mid(b, c);
        const ca = mid(c, a);
        next.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca);
      } else if (count === 2) {
        const [v, p, q] = !f[0] ? [c, a, b] : !f[1] ? [a, b, c] : [b, c, a];
        const m1 = mid(v as number, p as number);
        const m2 = mid(v as number, q as number);
        next.push(v as number, m1, m2, m1, p as number, q as number, m1, q as number, m2);
      } else {
        const [x, y, z] = f[0] ? [a, b, c] : f[1] ? [b, c, a] : [c, a, b];
        const m = mid(x as number, y as number);
        next.push(x as number, m, z as number, m, y as number, z as number);
      }
    }
    idx = next;
  }
  return { positions: Float32Array.from(pos), indices: Uint32Array.from(idx) };
}

export { bevelFootprint, type BevelMesh } from "./bevel-footprint";
