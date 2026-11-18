// Lane markings and crosswalks: thin painted pieces laid on the asphalt. Pure, no Three.js.
import { JUNCTION_CLEAR_M } from "./street-junctions";
import { arcLengths, DetailClass, EPS, pointAt, quad, type Buf, type Pt } from "./strip";

export const DASH_LENGTH_M = 8;
export const DASH_PITCH_M = 14;
/** 2 m (was 0.6): at play zoom a 0.6 m dash is under 1 px wide and has no clean pixel (F4, task 10.3). */
export const DASH_WIDTH_M = 2.0;
/** Dashes are only drawn on a stretch longer than this (after trimming). */
export const MARKING_MIN_STRETCH_M = 12;
export const MARKING_Y = 0.01;
export const CROSSWALK_Y = 0.012;
export const CROSSWALK_STRIPES = 6;
export const CROSSWALK_STRIPE_WIDTH_M = 2;
export const CROSSWALK_FROM_M = JUNCTION_CLEAR_M;
export const CROSSWALK_TO_M = JUNCTION_CLEAR_M + 2;
/** An arm needs at least this length for a crosswalk. */
export const CROSSWALK_MIN_ARM_M = 12;
/** Dashes keep this far clear of a crosswalk. */
export const CROSSWALK_CLEAR_M = 2.5;
/** The painted width of a crosswalk is the carriageway between the kerbs. */
const CARRIAGEWAY_HALF_M = 10.6;

/**
 * A painted strip between arc lengths s0 and s1, centred `lateral` metres from the centreline and
 * `halfWidth` wide each way. Follows polyline vertices; each segment gets its own square ends.
 */
export function paintPiece(
  buf: Buf, pts: readonly Pt[], cum: readonly number[], s0: number, s1: number,
  lateral: number, halfWidth: number, y: number, cls: number,
): void {
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = Math.max(s0, cum[i] as number);
    const b = Math.min(s1, cum[i + 1] as number);
    if (b - a < EPS) continue;
    const pa = pointAt(pts, cum, a);
    const pb = pointAt(pts, cum, b);
    const nx = -(pts[i + 1] as Pt).z + (pts[i] as Pt).z;
    const nz = (pts[i + 1] as Pt).x - (pts[i] as Pt).x;
    const nl = Math.hypot(nx, nz);
    if (nl < EPS) continue;
    const ox = nx / nl;
    const oz = nz / nl;
    const l0 = lateral - halfWidth;
    const l1 = lateral + halfWidth;
    quad(
      buf,
      [pa.x + ox * l0, y, pa.z + oz * l0], [pa.x + ox * l1, y, pa.z + oz * l1],
      [pb.x + ox * l1, y, pb.z + oz * l1], [pb.x + ox * l0, y, pb.z + oz * l0],
      cls,
    );
  }
}

/** Arc ranges of the dashes on a stretch of length `len` (centred, 8 m every 14 m); none under 12 m. */
export function dashRanges(len: number): [number, number][] {
  if (!(len > MARKING_MIN_STRETCH_M)) return [];
  const count = Math.floor((len - DASH_LENGTH_M) / DASH_PITCH_M) + 1;
  const span = (count - 1) * DASH_PITCH_M + DASH_LENGTH_M;
  const off = (len - span) / 2;
  const out: [number, number][] = [];
  for (let k = 0; k < count; k++) out.push([off + k * DASH_PITCH_M, off + k * DASH_PITCH_M + DASH_LENGTH_M]);
  return out;
}

/** Visible gap (m) between a bone's edge and the nearest paint edge. */
export const PICKUP_CLEARANCE_GAP_M = 0.7;
/** Half the bone width at scale 1 (TREAT_WIDTH_M / 2; a test pins the equality, readability.ts cannot be imported here). */
export const BONE_HALF_M = 2.3;
/** Bone centre to the end of a dash. */
export const DASH_CLEARANCE_M = BONE_HALF_M + DASH_WIDTH_M / 2 + PICKUP_CLEARANCE_GAP_M;
/** Bone centre to the nearest edge of a crosswalk stripe. */
export const CROSSWALK_CLEARANCE_M = BONE_HALF_M + PICKUP_CLEARANCE_GAP_M;
/** A dash piece shorter than this is dropped. */
export const MIN_DASH_M = 2;

/**
 * Dash ranges on a stretch of length `len` that hold bones at `treatArcs` (ascending, same arc frame). One dash per
 * gap between bones, centred, at most DASH_LENGTH_M long, ending at least DASH_CLEARANCE_M from every bone.
 * Pieces under MIN_DASH_M are dropped. With no bones the old `dashRanges(len)` applies.
 */
export function alignedDashRanges(len: number, treatArcs: readonly number[]): [number, number][] {
  if (treatArcs.length === 0) return dashRanges(len);
  const out: [number, number][] = [];
  const add = (lo: number, hi: number): void => {
    const a = Math.max(0, lo);
    const b = Math.min(len, hi);
    if (b - a < MIN_DASH_M) return;
    const d = Math.min(DASH_LENGTH_M, b - a);
    const mid = (a + b) / 2;
    out.push([mid - d / 2, mid + d / 2]);
  };
  let lo = 0;
  for (const t of treatArcs) {
    add(lo, t - DASH_CLEARANCE_M);
    lo = t + DASH_CLEARANCE_M;
  }
  add(lo, len);
  return out;
}

/**
 * Start arc (metres from the junction) of a crosswalk on an arm of length `armLen`: the smallest s0 >= CROSSWALK_FROM_M
 * with [s0, s0 + 2] at least CROSSWALK_CLEARANCE_M from every bone (`treatArcs` ascending, measured from the junction).
 * Null when no such window fits on the arm.
 */
export function crosswalkWindow(armLen: number, treatArcs: readonly number[], from = CROSSWALK_FROM_M): number | null {
  const width = CROSSWALK_TO_M - CROSSWALK_FROM_M;
  let s0 = Math.max(CROSSWALK_FROM_M, from);
  for (const t of treatArcs) {
    if (s0 < t + CROSSWALK_CLEARANCE_M && s0 + width > t - CROSSWALK_CLEARANCE_M) s0 = t + CROSSWALK_CLEARANCE_M;
  }
  return s0 + width <= armLen + EPS ? s0 : null;
}

/** Paint keeps this far (m) from a power-up centre: the junction clearance, above the pumpkin radius at the gate viewports. */
export const POWERUP_CLEARANCE_M = JUNCTION_CLEAR_M;

/** A point paint must keep `r` metres from, in the plane (quad edge to point). */
export type KeepOut = { x: number; z: number; r: number };

function segDist(px: number, pz: number, ax: number, az: number, bx: number, bz: number): number {
  const dx = bx - ax;
  const dz = bz - az;
  const l2 = dx * dx + dz * dz;
  const t = l2 < EPS ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / l2));
  return Math.hypot(px - (ax + t * dx), pz - (az + t * dz));
}

/** True when every quad written to `buf` from vertex `from` on keeps its distance from every keep-out point. */
export function quadsClear(buf: Buf, from: number, keep: readonly KeepOut[]): boolean {
  const p = buf.pos;
  for (let v = from; v + 3 < p.length / 3; v += 4) {
    const xs = [p[v * 3], p[v * 3 + 3], p[v * 3 + 6], p[v * 3 + 9]] as number[];
    const zs = [p[v * 3 + 2], p[v * 3 + 5], p[v * 3 + 8], p[v * 3 + 11]] as number[];
    const x0 = Math.min(...xs);
    const x1 = Math.max(...xs);
    const z0 = Math.min(...zs);
    const z1 = Math.max(...zs);
    for (const k of keep) {
      if (k.x < x0 - k.r || k.x > x1 + k.r || k.z < z0 - k.r || k.z > z1 + k.r) continue;
      let inside = false;
      for (let i = 0, j = 3; i < 4; j = i++) {
        const zi = zs[i] as number;
        const zj = zs[j] as number;
        if (zi > k.z !== zj > k.z && k.x < (((xs[j] as number) - (xs[i] as number)) * (k.z - zi)) / (zj - zi) + (xs[i] as number)) inside = !inside;
      }
      if (inside) return false;
      for (let i = 0; i < 4; i++) {
        const j = (i + 1) % 4;
        if (segDist(k.x, k.z, xs[i] as number, zs[i] as number, xs[j] as number, zs[j] as number) < k.r) return false;
      }
    }
  }
  return true;
}

type Mark = { pos: number; idx: number; cls: number };
const mark = (buf: Buf): Mark => ({ pos: buf.pos.length, idx: buf.idx.length, cls: buf.cls.length });
function rollback(buf: Buf, m: Mark): void {
  buf.pos.length = m.pos;
  buf.idx.length = m.idx;
  buf.cls.length = m.cls;
}

/**
 * Dashes along `sub` (already trimmed); `padStart` and `padEnd` keep them clear of crosswalks. With bones
 * (`treatArcs`, in the trimmed frame) the dashes sit in the gaps between them; `keepOut` arc ranges (slid crosswalks)
 * drop a dash. A dash closer in the plane than its radius to any `keep` point (a bone across a bend, a power-up) is
 * dropped. Returns the number of dashes dropped by the planar check.
 */
export function appendDashes(
  buf: Buf, sub: readonly Pt[], padStart: number, padEnd: number,
  treatArcs: readonly number[] = [], keepOut: readonly (readonly [number, number])[] = [], keep: readonly KeepOut[] = [],
): number {
  const cum = arcLengths(sub);
  const total = cum[cum.length - 1] as number;
  const ranges = treatArcs.length === 0
    ? dashRanges(total - padStart - padEnd).map(([a, b]): [number, number] => [padStart + a, padStart + b])
    : alignedDashRanges(total, treatArcs).filter(([a, b]) => !keepOut.some(([k0, k1]) => a < k1 && b > k0));
  let dropped = 0;
  for (const [a, b] of ranges) {
    const m = mark(buf);
    paintPiece(buf, sub, cum, a, b, 0, DASH_WIDTH_M / 2, MARKING_Y, DetailClass.MARKING);
    if (!quadsClear(buf, m.cls, keep)) {
      rollback(buf, m);
      dropped++;
    }
  }
  return dropped;
}

/** Centres of the crosswalk stripes across the carriageway (evenly spread between the kerbs). */
export function crosswalkCentres(): number[] {
  const pitch = (2 * CARRIAGEWAY_HALF_M) / CROSSWALK_STRIPES;
  return Array.from({ length: CROSSWALK_STRIPES }, (_, j) => -CARRIAGEWAY_HALF_M + (j + 0.5) * pitch);
}

/** A crosswalk 10 to 12 m from the junction, on the arm that starts (or ends) there. */
export function appendCrosswalk(
  buf: Buf, full: readonly Pt[], atStart: boolean, fromJunction = CROSSWALK_FROM_M, keep: readonly KeepOut[] = [],
): boolean {
  const cum = arcLengths(full);
  const total = cum[cum.length - 1] as number;
  if (total < CROSSWALK_MIN_ARM_M) return false;
  const m = mark(buf);
  const far = fromJunction + (CROSSWALK_TO_M - CROSSWALK_FROM_M);
  const s0 = atStart ? fromJunction : total - far;
  const s1 = atStart ? far : total - fromJunction;
  for (const c of crosswalkCentres()) {
    paintPiece(buf, full, cum, s0, s1, c, CROSSWALK_STRIPE_WIDTH_M / 2, CROSSWALK_Y, DetailClass.CROSSWALK);
  }
  if (quadsClear(buf, m.cls, keep)) return true;
  rollback(buf, m);
  return false;
}
