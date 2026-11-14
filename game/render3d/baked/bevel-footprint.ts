// Bevelled building prism for the bake (Requirement 20.4, 20.5). Pure: no Three.js, no I/O.
// Re-exported from env-geometry.ts.
import { BAKE } from "./bake-lighting";

export type BevelMesh = { positions: Float32Array; normals: Float32Array; indices: Uint32Array };

type V2 = readonly [number, number];
const norm2 = (x: number, z: number): V2 => {
  const l = Math.hypot(x, z);
  return l < 1e-12 ? [0, 0] : [x / l, z / l];
};
const cross2 = (a: V2, b: V2, c: V2): number => (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);

function signedArea(p: readonly V2[]): number {
  let a = 0;
  for (let i = 0; i < p.length; i++) {
    const q = p[(i + 1) % p.length] as V2;
    a += (p[i] as V2)[0] * q[1] - q[0] * (p[i] as V2)[1];
  }
  return a / 2;
}

/** Ear clipping of a simple polygon with positive signed area. Returns index triples. */
function earClip(p: readonly V2[]): number[] {
  const rest = p.map((_, i) => i);
  const out: number[] = [];
  const inside = (t: V2, a: V2, b: V2, c: V2): boolean =>
    cross2(a, b, t) >= 0 && cross2(b, c, t) >= 0 && cross2(c, a, t) >= 0;
  while (rest.length > 3) {
    let clipped = false;
    for (let k = 0; k < rest.length && !clipped; k++) {
      const ia = rest[(k + rest.length - 1) % rest.length] as number;
      const ib = rest[k] as number;
      const ic = rest[(k + 1) % rest.length] as number;
      const a = p[ia] as V2;
      const b = p[ib] as V2;
      const c = p[ic] as V2;
      const cr = cross2(a, b, c);
      if (Math.abs(cr) < 1e-12) {
        rest.splice(k, 1); // collinear: drop without a triangle
        clipped = true;
      } else if (cr > 0 && !rest.some((r) => r !== ia && r !== ib && r !== ic && inside(p[r] as V2, a, b, c))) {
        out.push(ia, ib, ic);
        rest.splice(k, 1);
        clipped = true;
      }
    }
    if (!clipped) {
      for (let k = 1; k + 1 < rest.length; k++) out.push(rest[0] as number, rest[k] as number, rest[k + 1] as number);
      return out;
    }
  }
  if (rest.length === 3) out.push(rest[0] as number, rest[1] as number, rest[2] as number);
  return out;
}

// Unit normal 22.5 degrees from horizontal / vertical: the average of a face and its 45 degree bevel.
const COS22 = Math.cos(Math.PI / 8);
const SIN22 = Math.sin(Math.PI / 8);

/**
 * A prism over `polygon` (x, z pairs) with every vertical corner chamfered by `bevelM` and the roof
 * edge chamfered by the same amount. Vertex normals average the two adjoining faces, so no vertex
 * normal is more than 45 degrees from a face that uses it. A wall edge loop is added at
 * WALL_AO_HEIGHT_M when the wall is taller than that. `bevelM` is clamped to 0.4 of the shortest edge.
 */
export function bevelFootprint(polygon: readonly V2[], bevelM: number, heightM = 6): BevelMesh {
  let pts = polygon.filter((p, i) => i === 0 || p[0] !== (polygon[0] as V2)[0] || p[1] !== (polygon[0] as V2)[1]);
  const empty: BevelMesh = { positions: new Float32Array(0), normals: new Float32Array(0), indices: new Uint32Array(0) };
  if (pts.length < 3 || Math.abs(signedArea(pts)) < 1e-9) return empty;
  if (signedArea(pts) < 0) pts = pts.slice().reverse();
  const n = pts.length;
  const dir: V2[] = [];
  const out: V2[] = [];
  let minLen = Infinity;
  for (let i = 0; i < n; i++) {
    const a = pts[i] as V2;
    const b = pts[(i + 1) % n] as V2;
    minLen = Math.min(minLen, Math.hypot(b[0] - a[0], b[1] - a[1]));
    const d = norm2(b[0] - a[0], b[1] - a[1]);
    dir.push(d);
    out.push([d[1], -d[0]]);
  }
  const b = Math.max(0, Math.min(bevelM, 0.4 * minLen));
  const H = Math.max(heightM, 2 * b + 0.01);
  const ring: V2[] = [];
  const hn: V2[] = [];
  for (let i = 0; i < n; i++) {
    const p = pts[i] as V2;
    const dp = dir[(i + n - 1) % n] as V2;
    const di = dir[i] as V2;
    const np = out[(i + n - 1) % n] as V2;
    const ni = out[i] as V2;
    const nc0 = norm2(np[0] + ni[0], np[1] + ni[1]);
    const nc: V2 = nc0[0] === 0 && nc0[1] === 0 ? ni : nc0;
    ring.push([p[0] - dp[0] * b, p[1] - dp[1] * b], [p[0] + di[0] * b, p[1] + di[1] * b]);
    hn.push(norm2(np[0] + nc[0], np[1] + nc[1]), norm2(ni[0] + nc[0], ni[1] + nc[1]));
  }
  const m = ring.length;
  const topWall = H - b;
  const ys = [0];
  if (BAKE.WALL_AO_HEIGHT_M < topWall - 1e-6) ys.push(BAKE.WALL_AO_HEIGHT_M);
  ys.push(topWall);

  const P: number[] = [];
  const N: number[] = [];
  const I: number[] = [];
  const addV = (x: number, y: number, z: number, nx: number, ny: number, nz: number): number => {
    P.push(x, y, z);
    N.push(nx, ny, nz);
    return P.length / 3 - 1;
  };
  const tri = (a: number, c: number, d: number, want: readonly [number, number, number]): void => {
    const g = (i: number, j: number): number => (P[i * 3 + j] as number);
    const u = [g(c, 0) - g(a, 0), g(c, 1) - g(a, 1), g(c, 2) - g(a, 2)] as const;
    const v = [g(d, 0) - g(a, 0), g(d, 1) - g(a, 1), g(d, 2) - g(a, 2)] as const;
    const nx = u[1] * v[2] - u[2] * v[1];
    const ny = u[2] * v[0] - u[0] * v[2];
    const nz = u[0] * v[1] - u[1] * v[0];
    if (Math.hypot(nx, ny, nz) < 1e-12) return;
    if (nx * want[0] + ny * want[1] + nz * want[2] >= 0) I.push(a, c, d);
    else I.push(a, d, c);
  };
  const levels: number[][] = ys.map((y, j) => {
    const top = j === ys.length - 1;
    return ring.map((r, k) => {
      const h = hn[k] as V2;
      return top ? addV(r[0], y, r[1], h[0] * COS22, SIN22, h[1] * COS22) : addV(r[0], y, r[1], h[0], 0, h[1]);
    });
  });
  const roofV = ring.map((r, k) => {
    const h = hn[k] as V2;
    return addV(r[0] - h[0] * b, H, r[1] - h[1] * b, h[0] * SIN22, COS22, h[1] * SIN22);
  });
  const strips = [...levels, roofV];
  for (let j = 0; j + 1 < strips.length; j++) {
    const lo = strips[j] as number[];
    const hi = strips[j + 1] as number[];
    const bevel = j + 2 === strips.length;
    for (let k = 0; k < m; k++) {
      const k2 = (k + 1) % m;
      const h0 = hn[k] as V2;
      const h1 = hn[k2] as V2;
      const want: [number, number, number] = [h0[0] + h1[0], bevel ? 1 : 0, h0[1] + h1[1]];
      tri(lo[k] as number, lo[k2] as number, hi[k2] as number, want);
      tri(lo[k] as number, hi[k2] as number, hi[k] as number, want);
    }
  }
  const roofPts: V2[] = roofV.map((v) => [P[v * 3] as number, P[v * 3 + 2] as number]);
  const ears = earClip(roofPts);
  for (let e = 0; e < ears.length; e += 3) {
    tri(roofV[ears[e] as number] as number, roofV[ears[e + 1] as number] as number, roofV[ears[e + 2] as number] as number, [0, 1, 0]);
  }
  return { positions: Float32Array.from(P), normals: Float32Array.from(N), indices: Uint32Array.from(I) };
}
