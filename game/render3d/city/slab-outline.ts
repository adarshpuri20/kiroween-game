/**
 * Slab outline (visual-city-shape task 9.1, Requirements 6.1, 6.5, 6.6, 6.8, 6.10).
 *
 * The outline is the iso-contour at SLAB_MARGIN_M of the distance field to the street and footprint
 * geometry: the boundary of the union of discs of that radius around every point and segment.
 * It is concave where the network is, contains every input and keeps every input at least the
 * margin from the edge. Pure and deterministic: fixed iteration order, no randomness.
 * Coordinates are [x, z] metres, the same plane as the maze and the Buildings_File.
 */
import {
  distanceToSegment,
  isSelfIntersecting,
  orientCounterClockwise,
  pointInRing,
  ringArea,
  simplifyRing,
  type Point,
  type Ring,
} from "./ring";
import { SLAB_MARGIN_M } from "../readability";

export type Pt = Point;
export type Seg = { readonly a: Pt; readonly b: Pt };

export { SLAB_MARGIN_M };
export const SLAB_GRID_M = 2;
/** Douglas-Peucker tolerance; halved up to SIMPLIFY_RETRIES times if the result self-intersects. */
export const SLAB_SIMPLIFY_M = 1.2;
const SIMPLIFY_RETRIES = 4;
/** Upper bound on bridge rounds, so a pathological input cannot loop. */
const MAX_BRIDGES = 64;

type Field = { v: Float32Array; nx: number; nz: number; x0: number; z0: number };

function buildField(points: readonly Pt[], segs: readonly Seg[]): Field {
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  const grow = (p: Pt) => {
    minX = Math.min(minX, p[0]);
    maxX = Math.max(maxX, p[0]);
    minZ = Math.min(minZ, p[1]);
    maxZ = Math.max(maxZ, p[1]);
  };
  for (const p of points) grow(p);
  for (const s of segs) {
    grow(s.a);
    grow(s.b);
  }
  const reach = SLAB_MARGIN_M + 2 * SLAB_GRID_M; // nodes this close to geometry get an exact distance
  const pad = reach + 2 * SLAB_GRID_M; // border nodes stay outside, so every contour closes
  const x0 = Math.floor((minX - pad) / SLAB_GRID_M) * SLAB_GRID_M;
  const z0 = Math.floor((minZ - pad) / SLAB_GRID_M) * SLAB_GRID_M;
  const nx = Math.ceil((maxX + pad - x0) / SLAB_GRID_M) + 1;
  const nz = Math.ceil((maxZ + pad - z0) / SLAB_GRID_M) + 1;
  const far = SLAB_MARGIN_M + 4 * SLAB_GRID_M;
  const v = new Float32Array(nx * nz).fill(far);
  const stamp = (ax: number, az: number, bx: number, bz: number) => {
    const i0 = Math.max(0, Math.floor((Math.min(ax, bx) - reach - x0) / SLAB_GRID_M));
    const i1 = Math.min(nx - 1, Math.ceil((Math.max(ax, bx) + reach - x0) / SLAB_GRID_M));
    const j0 = Math.max(0, Math.floor((Math.min(az, bz) - reach - z0) / SLAB_GRID_M));
    const j1 = Math.min(nz - 1, Math.ceil((Math.max(az, bz) + reach - z0) / SLAB_GRID_M));
    // Same arithmetic as `distanceToSegment`, inlined. `Math.hypot` is the cost, so a node whose squared distance is
    // clearly above the stored one (relative margin 1e-9, far above rounding error) skips it: it could not win anyway.
    const dx = bx - ax;
    const dz = bz - az;
    const len2 = dx * dx + dz * dz;
    for (let j = j0; j <= j1; j++) {
      const nzPos = z0 + j * SLAB_GRID_M;
      for (let i = i0; i <= i1; i++) {
        const nxPos = x0 + i * SLAB_GRID_M;
        const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((nxPos - ax) * dx + (nzPos - az) * dz) / len2));
        const ex = nxPos - (ax + t * dx);
        const ez = nzPos - (az + t * dz);
        const k = j * nx + i;
        const cur = v[k] as number;
        const lim = cur * 1.000000001;
        if (ex * ex + ez * ez > lim * lim) continue;
        const d = Math.hypot(ex, ez);
        if (d < cur) v[k] = d;
      }
    }
  };
  for (const p of points) stamp(p[0], p[1], p[0], p[1]);
  for (const s of segs) stamp(s.a[0], s.a[1], s.b[0], s.b[1]);
  return { v, nx, nz, x0, z0 };
}

/** Marching squares at the margin level. Returns every closed contour (outer boundaries and holes). */
function contours(f: Field): Point[][] {
  const { v, nx, nz } = f;
  const level = SLAB_MARGIN_M;
  const at = (i: number, j: number) => v[j * nx + i] as number;
  // Edge ids: horizontal edge leaving node (i, j) is 2k, vertical edge is 2k + 1, k = j * nx + i.
  const edgePoint = (id: number): Point => {
    const k = id >> 1;
    const i = k % nx;
    const j = (k - i) / nx;
    const horizontal = (id & 1) === 0;
    const va = at(i, j);
    const vb = horizontal ? at(i + 1, j) : at(i, j + 1);
    const t = (level - va) / (vb - va);
    return horizontal
      ? [f.x0 + (i + t) * SLAB_GRID_M, f.z0 + j * SLAB_GRID_M]
      : [f.x0 + i * SLAB_GRID_M, f.z0 + (j + t) * SLAB_GRID_M];
  };
  const adj = new Map<number, number[]>();
  const link = (p: number, q: number) => {
    (adj.get(p) ?? adj.set(p, []).get(p)!).push(q);
    (adj.get(q) ?? adj.set(q, []).get(q)!).push(p);
  };
  for (let j = 0; j < nz - 1; j++) {
    for (let i = 0; i < nx - 1; i++) {
      const va = at(i, j);
      const vb = at(i + 1, j);
      const vc = at(i + 1, j + 1);
      const vd = at(i, j + 1);
      const code = (va < level ? 1 : 0) | (vb < level ? 2 : 0) | (vc < level ? 4 : 0) | (vd < level ? 8 : 0);
      if (code === 0 || code === 15) continue;
      const k = j * nx + i;
      const e0 = 2 * k; // bottom a-b
      const e1 = 2 * (k + 1) + 1; // right b-c
      const e2 = 2 * (k + nx); // top d-c
      const e3 = 2 * k + 1; // left a-d
      switch (code) {
        case 1: case 14: link(e3, e0); break;
        case 2: case 13: link(e0, e1); break;
        case 3: case 12: link(e3, e1); break;
        case 4: case 11: link(e1, e2); break;
        case 6: case 9: link(e0, e2); break;
        case 7: case 8: link(e3, e2); break;
        default: {
          // Saddles (5: a, c inside; 10: b, d inside). The cell centre decides which pair joins.
          const centreInside = (va + vb + vc + vd) / 4 < level;
          const joinAC = code === 5;
          if (centreInside === joinAC) {
            link(e0, e1);
            link(e2, e3);
          } else {
            link(e3, e0);
            link(e1, e2);
          }
        }
      }
    }
  }
  const ids = [...adj.keys()].sort((p, q) => p - q);
  const seen = new Set<number>();
  const loops: Point[][] = [];
  for (const start of ids) {
    if (seen.has(start)) continue;
    const loop: Point[] = [];
    let prev = -1;
    let cur = start;
    while (!seen.has(cur)) {
      seen.add(cur);
      loop.push(edgePoint(cur));
      const next = (adj.get(cur) as number[]).find((n) => n !== prev && !seen.has(n));
      if (next === undefined) break;
      prev = cur;
      cur = next;
    }
    const clean = loop.filter((p, i) => {
      const q = loop[(i + 1) % loop.length] as Point;
      return Math.abs(p[0] - q[0]) > 1e-9 || Math.abs(p[1] - q[1]) > 1e-9;
    });
    if (clean.length >= 3) loops.push(clean);
  }
  return loops;
}

function onBoundary(p: Point, ring: readonly Point[]): boolean {
  for (let i = 0; i < ring.length; i++) {
    if (distanceToSegment(p, ring[i] as Point, ring[(i + 1) % ring.length] as Point) <= 1e-9) return true;
  }
  return false;
}

/**
 * True when `inner` lies inside `outer`. Contours never cross, but two may touch at a grid node
 * (tangent discs), so a vertex on the other boundary decides nothing; the first vertex strictly
 * inside or strictly outside does.
 */
function nestedIn(inner: readonly Point[], outer: readonly Point[]): boolean {
  for (const p of inner) {
    if (onBoundary(p, outer)) continue;
    return pointInRing(p, outer);
  }
  return false;
}

/** Outer boundaries only: a loop nested inside an odd number of other loops is a hole. */
function outerLoops(loops: readonly Point[][]): Point[][] {
  return loops.filter((l, i) => {
    let depth = 0;
    for (let k = 0; k < loops.length; k++) {
      if (k !== i && nestedIn(l, loops[k] as Point[])) depth++;
    }
    return depth % 2 === 0;
  });
}

function pickLargest(rings: readonly Point[][]): Point[] {
  return rings.reduce((best, r) => (ringArea(r) > ringArea(best) ? r : best)) as Point[];
}

/**
 * Several outer components (streets split by a gap over 2 x margin): add one connecting segment
 * between the closest pair of inputs that lie in different components, then rebuild.
 */
function bridgePair(inputs: readonly Pt[], outers: readonly Point[][]): Seg | null {
  const group = inputs.map((p) => outers.findIndex((o) => pointInRing(p, o)));
  let best: Seg | null = null;
  let bestD = Infinity;
  for (let i = 0; i < inputs.length; i++) {
    for (let j = i + 1; j < inputs.length; j++) {
      if (group[i] === group[j]) continue;
      const a = inputs[i] as Pt;
      const b = inputs[j] as Pt;
      const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (d < bestD) {
        bestD = d;
        best = { a, b };
      }
    }
  }
  return best;
}

/**
 * Simple counter-clockwise polygon around `points` and `segments`, SLAB_MARGIN_M away from them.
 * Works with street data alone. Returns [] when there is no input.
 */
export function slabOutline(points: readonly Pt[], segments: readonly Seg[]): Ring {
  if (points.length === 0 && segments.length === 0) return [];
  const inputs: Pt[] = [...points];
  for (const s of segments) inputs.push(s.a, s.b);
  const extra: Seg[] = [];
  let raw: Point[] = [];
  for (let round = 0; round <= MAX_BRIDGES; round++) {
    const loops = outerLoops(contours(buildField(points, [...segments, ...extra])));
    if (loops.length === 0) return [];
    raw = pickLargest(loops);
    if (loops.length === 1) break;
    const bridge = bridgePair(inputs, loops);
    if (!bridge) break;
    extra.push(bridge);
  }
  const ccw = orientCounterClockwise(raw);
  let tol = SLAB_SIMPLIFY_M;
  for (let n = 0; n <= SIMPLIFY_RETRIES; n++, tol /= 2) {
    const simple = simplifyRing(ccw, tol);
    if (!isSelfIntersecting(simple)) return simple;
  }
  return ccw;
}
