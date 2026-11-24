// Street strip primitives shared by streets.ts and the street detail modules. Pure geometry, no Three.js.
// Output is Scene_Space (x east, y up, z = -y). Positions are Float64 at the call sites so the centreline
// stays within 1e-6 m of the polyline at city-scale coordinates.

export const STREET_WIDTH = 22;
export const SIDEWALK_WIDTH = 3;

const MAX_MITRE = 2;
export const EPS = 1e-9;

export type RibbonGeometry = { positions: Float64Array; indices: Uint32Array };
export type Pt = { x: number; z: number };
export type V3 = readonly [number, number, number];

/** Class of a street detail vertex; `bake-detail.ts` maps it to an albedo. */
export const DetailClass = { KERB_TOP: 0, KERB_FACE: 1, MARKING: 2, CROSSWALK: 3, PORTAL: 4, BARRIER: 5 } as const;
export type DetailClassId = (typeof DetailClass)[keyof typeof DetailClass];

/** Growing buffers: positions, triangle indices and one class id per vertex. */
export type Buf = { pos: number[]; idx: number[]; cls: number[] };

export function newBuf(): Buf {
  return { pos: [], idx: [], cls: [] };
}

// Scene-plane points with consecutive duplicates removed (zero-length segments skipped).
export function scenePoints(polyline: readonly (readonly [number, number])[]): Pt[] {
  const out: Pt[] = [];
  for (const [x, y] of polyline) {
    const last = out[out.length - 1];
    if (last && Math.hypot(x - last.x, -y - last.z) < EPS) continue;
    out.push({ x, z: -y });
  }
  return out;
}

/**
 * Appends one strip between lateral offsets `a` and `b` (metres from the centreline). The edge at `a` is at
 * height `ya` and the edge at `b` at `yb`, so one routine builds flat strips (`ya === yb`) and sloped or
 * vertical ones (`a === b` with `ya !== yb` is a vertical face). Callers keep `|b| >= |a|` (`b` is the outer edge).
 */
export function appendSlopedStrip(
  pts: readonly Pt[], a: number, b: number, ya: number, yb: number, pos: number[], idx: number[],
): void {
  const n = pts.length;
  const base = pos.length / 3;
  // Segment side vectors, s = (-dz, dx) for direction (dx, dz).
  const sx: number[] = [];
  const sz: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    const p = pts[i] as Pt;
    const q = pts[i + 1] as Pt;
    const dx = q.x - p.x;
    const dz = q.z - p.z;
    const len = Math.hypot(dx, dz);
    sx.push(-dz / len);
    sz.push(dx / len);
  }
  const SX = (i: number): number => sx[i] as number;
  const SZ = (i: number): number => sz[i] as number;
  for (let i = 0; i < n; i++) {
    const p = pts[i] as Pt;
    let nx: number;
    let nz: number;
    let scale = 1;
    if (i === 0) {
      nx = SX(0);
      nz = SZ(0);
    } else if (i === n - 1) {
      nx = SX(n - 2);
      nz = SZ(n - 2);
    } else {
      const mx = SX(i - 1) + SX(i);
      const mz = SZ(i - 1) + SZ(i);
      const ml = Math.hypot(mx, mz);
      if (ml < EPS) {
        nx = SX(i);
        nz = SZ(i);
      } else {
        nx = mx / ml;
        nz = mz / ml;
        const d = nx * SX(i) + nz * SZ(i);
        // Mitre, but never reach past the slab margin (F1): a sharp bend would push the outer edge beyond the
        // slab top. Largest lateral reach is 18 m, under SLAB_MARGIN_M (20) less the outline simplify error.
        // Every caller passes |b| >= |a|, so |b| is the outer edge.
        scale = Math.min(d < 1 / MAX_MITRE ? MAX_MITRE : 1 / d, 18 / Math.abs(b));
      }
    }
    pos.push(p.x + nx * a * scale, ya, p.z + nz * a * scale);
    pos.push(p.x + nx * b * scale, yb, p.z + nz * b * scale);
  }
  for (let i = 0; i < n - 1; i++) {
    const a0 = base + i * 2;
    const b0 = a0 + 1;
    const a1 = a0 + 2;
    const b1 = a0 + 3;
    idx.push(a0, b0, a1, b0, b1, a1);
  }
}

/** A strip into `buf`, every new vertex tagged with class `cls`. */
export function strip(
  buf: Buf, pts: readonly Pt[], a: number, b: number, ya: number, yb: number, cls: number,
): void {
  if (pts.length < 2) return;
  appendSlopedStrip(pts, a, b, ya, yb, buf.pos, buf.idx);
  while (buf.cls.length < buf.pos.length / 3) buf.cls.push(cls);
}

function area2(a: V3, b: V3, c: V3): number {
  const ux = b[0] - a[0];
  const uy = b[1] - a[1];
  const uz = b[2] - a[2];
  const vx = c[0] - a[0];
  const vy = c[1] - a[1];
  const vz = c[2] - a[2];
  return Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
}

/** One quad (a, b, c, d in order around its edge) as two triangles; degenerate triangles are dropped. */
export function quad(buf: Buf, a: V3, b: V3, c: V3, d: V3, cls: number): void {
  const base = buf.pos.length / 3;
  for (const p of [a, b, c, d]) {
    buf.pos.push(p[0], p[1], p[2]);
    buf.cls.push(cls);
  }
  if (area2(a, b, c) > 1e-9) buf.idx.push(base, base + 1, base + 2);
  if (area2(a, c, d) > 1e-9) buf.idx.push(base, base + 2, base + 3);
}

/** A ladder of quads between two rows of equal length. */
export function ladder(buf: Buf, rowA: readonly V3[], rowB: readonly V3[], cls: number): void {
  for (let k = 0; k + 1 < rowA.length; k++) {
    quad(buf, rowA[k] as V3, rowB[k] as V3, rowB[k + 1] as V3, rowA[k + 1] as V3, cls);
  }
}

export function finish(pos: number[], idx: number[]): RibbonGeometry {
  return { positions: Float64Array.from(pos), indices: Uint32Array.from(idx) };
}

/** Polyline length and the cumulative arc length at each point. */
export function arcLengths(pts: readonly Pt[]): number[] {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) {
    const p = pts[i - 1] as Pt;
    const q = pts[i] as Pt;
    cum.push((cum[i - 1] as number) + Math.hypot(q.x - p.x, q.z - p.z));
  }
  return cum;
}

/** The point at arc length `s` and the unit direction of the segment there (forward travel). */
export function pointAt(pts: readonly Pt[], cum: readonly number[], s: number): { x: number; z: number; dx: number; dz: number } {
  const total = cum[cum.length - 1] as number;
  const t = Math.min(total, Math.max(0, s));
  let i = 0;
  while (i < pts.length - 2 && (cum[i + 1] as number) < t) i++;
  const p = pts[i] as Pt;
  const q = pts[i + 1] as Pt;
  const len = Math.max(EPS, (cum[i + 1] as number) - (cum[i] as number));
  const f = (t - (cum[i] as number)) / len;
  return { x: p.x + (q.x - p.x) * f, z: p.z + (q.z - p.z) * f, dx: (q.x - p.x) / len, dz: (q.z - p.z) / len };
}

/** The polyline between arc lengths `a` and `total - b`; null when under 0.5 m would remain. */
export function trimPolyline(pts: readonly Pt[], a: number, b: number): Pt[] | null {
  if (a <= 0 && b <= 0) return pts.slice();
  const cum = arcLengths(pts);
  const total = cum[cum.length - 1] as number;
  const s0 = Math.max(0, a);
  const s1 = total - Math.max(0, b);
  if (s1 - s0 < 0.5) return null;
  const first = pointAt(pts, cum, s0);
  const last = pointAt(pts, cum, s1);
  const out: Pt[] = [{ x: first.x, z: first.z }];
  for (let i = 1; i < pts.length - 1; i++) {
    const c = cum[i] as number;
    if (c > s0 + EPS && c < s1 - EPS) out.push(pts[i] as Pt);
  }
  out.push({ x: last.x, z: last.z });
  return out;
}
