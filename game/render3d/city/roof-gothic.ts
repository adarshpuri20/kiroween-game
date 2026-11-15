/**
 * Gothic base roofs (visual-gothic-tracking task 5.2, Requirements 4.2, 4.6, 4.8, 4.11, 4.12):
 * crenellated parapet, pointed gable and steep hip. Original designs. Pure and deterministic.
 * Rings are clean counter-clockwise Local_Plane rings (`cleanRing`). The eave ring of every style is the
 * footprint ring itself, so nothing overhangs; only turrets and towers may overhang (roof-towers.ts).
 * Each `add*` draws the roof feature only, not the flat cap (the cap stays in roof.ts).
 */
import { insetPrepared, prepareRing } from "./facade-ring";
import { bestInterior, clipHalf, insertCrossings, minAreaRect } from "./roof-frame";
import { FACTOR_SLOPE, FACTOR_TRIM, below, scenePoint } from "./roof-mesh";
import type { RoofMesh, Vec3 } from "./roof-mesh";
import { addBox } from "./roof-mesh";
import { merlonsOnEdge } from "./roof-merlons";
import type { MerlonShape } from "./roof-merlons";
import { isSelfIntersecting, pointInRing, segmentsIntersect } from "./ring";
import type { Point, Ring } from "./ring";
import { triangulateRing } from "./ring-triangulate";

/** Features may extend outside the footprint by at most this much (m). */
export const ROOF_OVERHANG_M = 0.6;
export const COPING_W_M = 0.5;
export const COPING_H_M = 0.3;
// Task 5.5 C1 (old values in brackets): merlons 1.5 m wide [1.2], 1.2 m tall [1.0], every 3.0 m [2.4].
export const MERLON_LEN_M = 1.5;
export const MERLON_H_M = 1.2;
export const MERLON_SPACING_M = 3.0;
const MERLON_END_MARGIN_M = 0.6;
const MERLON_SHAPE: MerlonShape = { len: MERLON_LEN_M, endMargin: MERLON_END_MARGIN_M, copingW: COPING_W_M };
/** Pitched roofs are at least this steep (degrees from horizontal). */
export const MIN_PITCH_DEG = 58; // task 8.2 fold-in [was 50]
export const TAN_MIN_PITCH = Math.tan((MIN_PITCH_DEG * Math.PI) / 180);
export const GABLE_RISE_MIN_M = 3;
/** [6] Highest gable rise. A gable that would need more for 50 degrees falls back to a parapet. */
export const GABLE_RISE_MAX_M = 13; // roof-read fix [was 11, task 8.2: 8]; the 14 m roof limit (Property 10) is unchanged
/** Smallest hip rise: a hip that cannot rise this high at 50 degrees falls back to a parapet. */
export const HIP_RISE_MIN_M = 1.5;
export const HIP_RISE_MAX_M = 13; // roof-read fix [was 11, task 8.2: 8]
/** The hip's flat top is the ring inset by this share of the inradius (the slope run). */
export const HIP_INSET_SHARE = 0.8; // roof-read fix [was 0.4: a 60% flat top read as a slab from above]
/** A hip whose inset ring does not fit retries with the run scaled by each of these, longest first. */
export const HIP_RUN_STEPS: readonly number[] = [1, 0.75, 0.55, 0.4];

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

/** A point `d` metres to the left (inside, for a ccw ring) of the edge direction (dx, dy). */
const inward = (dx: number, dy: number): Point => [-dy, dx];

/**
 * Wall-top coping strip plus box merlons. Returns the height of the highest point above `y` the roof
 * reaches under the merlons' base (the coping), which a tower stands on.
 */
export type ParapetOptions = {
  merlonSpacing?: number;
  /** false draws the coping strip only (the minimum roof of the trim). */
  merlons?: boolean;
  /** Receives the merlons (the detail mesh); defaults to `mesh`. */
  detail?: RoofMesh;
  /** Local_Plane test: merlon corners must pass it (keeps merlons on the slab where an edge spans a concavity). */
  inside?: (p: Point) => boolean;
};

const copingMemo = new WeakMap<Ring, Ring | null>();
function copingInset(ring: Ring): Ring | null {
  if (copingMemo.has(ring)) return copingMemo.get(ring) as Ring | null;
  const r = insetPrepared(prepareRing(ring, false), COPING_W_M);
  copingMemo.set(ring, r);
  return r;
}

export function addParapet(mesh: RoofMesh, ring: Ring, y: number, opts: ParapetOptions = {}): number {
  const detail = opts.detail ?? mesh;
  const wantMerlons = opts.merlons !== false;
  const spacing = Math.max(MERLON_LEN_M + 0.2, opts.merlonSpacing ?? MERLON_SPACING_M);
  const yt = y + COPING_H_M;
  const n = ring.length;
  const innerRing = copingInset(ring);
  for (let k = 0; k < n; k++) {
    const p = ring[k] as Point;
    const q = ring[(k + 1) % n] as Point;
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (len < 1e-6) continue;
    const dx = (q[0] - p[0]) / len;
    const dy = (q[1] - p[1]) / len;
    const [nx, ny] = inward(dx, dy);
    const mid: Point = [(p[0] + q[0]) / 2 + nx * COPING_W_M * 0.5, (p[1] + q[1]) / 2 + ny * COPING_W_M * 0.5];
    const centre = scenePoint(mid, y + COPING_H_M / 2);
    if (innerRing) {
      const ip = innerRing[k] as Point;
      const iq = innerRing[(k + 1) % n] as Point;
      mesh.quad(scenePoint(p, yt), scenePoint(q, yt), scenePoint(iq, yt), scenePoint(ip, yt), below(scenePoint(p, yt)), FACTOR_TRIM, 1);
      mesh.quad(scenePoint(p, y), scenePoint(q, y), scenePoint(q, yt), scenePoint(p, yt), centre, FACTOR_TRIM);
      mesh.quad(scenePoint(ip, yt), scenePoint(iq, yt), scenePoint(iq, y), scenePoint(ip, y), centre, FACTOR_TRIM);
    }
    if (!wantMerlons) continue;
    const hl = MERLON_LEN_M / 2;
    for (const m of merlonsOnEdge(ring, k, spacing, opts.inside, MERLON_SHAPE)) {
      addBox(detail, m.cx, m.cy, dx, dy, hl, COPING_W_M * 0.5, yt, yt + MERLON_H_M, { factor: FACTOR_TRIM, topCap: true });
    }
  }
  return COPING_H_M;
}

/** Two slopes along the long axis of the minimum rectangle, with gable end walls. Returns the ridge rise. */
export function addGable(mesh: RoofMesh, ring: Ring, y: number, maxRise = GABLE_RISE_MAX_M): number | null {
  const r = minAreaRect(ring);
  const wx = -r.uy;
  const wy = r.ux;
  const s = (p: Point): number => (p[0] - r.cx) * wx + (p[1] - r.cy) * wy;
  const hs = Math.max(r.halfShort, 1e-6);
  // 50 degrees or steeper (task 5.5 C1): the rise follows the half-width; too wide for the cap means no gable.
  const rise = Math.max(GABLE_RISE_MIN_M, TAN_MIN_PITCH * hs);
  if (rise > Math.min(maxRise, GABLE_RISE_MAX_M) + 1e-9) return null;
  const lift = (p: Point): number => y + rise * Math.max(0, 1 - Math.abs(s(p)) / hs);
  const { ring2, tris } = gableSplit(ring, s);
  for (const [a, b, c] of tris) {
    const v = (p: Point): Vec3 => scenePoint(p, lift(p));
    const e = (p: Point): number => (lift(p) - y < 1e-6 ? 1 : 0);
    mesh.tri(v(a), v(b), v(c), below(v(a)), FACTOR_SLOPE, [e(a), e(b), e(c)]);
  }
  const n = ring2.length;
  for (let k = 0; k < n; k++) {
    const p = ring2[k] as Point;
    const q = ring2[(k + 1) % n] as Point;
    const hp = lift(p) - y;
    const hq = lift(q) - y;
    if (hp < 1e-6 && hq < 1e-6) continue;
    const mid: Point = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
    const [nx, ny] = inward((q[0] - p[0]) / len, (q[1] - p[1]) / len);
    const hint = scenePoint([mid[0] + nx, mid[1] + ny], y + (hp + hq) / 4);
    mesh.quad(scenePoint(p, y), scenePoint(q, y), scenePoint(q, y + hq), scenePoint(p, y + hp), hint, FACTOR_SLOPE, 1);
  }
  return rise;
}

type GableSplit = { ring2: Point[]; tris: [Point, Point, Point][] };
const gableMemo = new WeakMap<Ring, GableSplit>();

/** The ring cut along the ridge and triangulated per half; independent of the rise, so memoised per ring. */
function gableSplit(ring: Ring, s: (p: Point) => number): GableSplit {
  const hit = gableMemo.get(ring);
  if (hit) return hit;
  const ring2 = insertCrossings(ring, s);
  const tris: [Point, Point, Point][] = [];
  for (const sign of [1, -1] as const) {
    const half = clipHalf(ring2, s, sign);
    if (half.length < 3) continue;
    for (const [i, j, k] of chunk3(triangulateRing(half))) tris.push([half[i] as Point, half[j] as Point, half[k] as Point]);
  }
  const out = { ring2, tris };
  gableMemo.set(ring, out);
  return out;
}

function chunk3(idx: readonly number[]): [number, number, number][] {
  const out: [number, number, number][] = [];
  for (let i = 0; i + 2 < idx.length; i += 3) out.push([idx[i] as number, idx[i + 1] as number, idx[i + 2] as number]);
  return out;
}

/** True when every vertex of `inner` is inside `ring` and no inner edge crosses a ring edge (non-convex rings can fail). */
function innerFits(inner: Ring, ring: Ring): boolean {
  if (!inner.every((p) => pointInRing(p, ring))) return false;
  for (let i = 0; i < inner.length; i++) {
    const a = inner[i] as Point;
    const b = inner[(i + 1) % inner.length] as Point;
    for (let j = 0; j < ring.length; j++) {
      if (segmentsIntersect(a, b, ring[j] as Point, ring[(j + 1) % ring.length] as Point)) return false;
    }
  }
  return true;
}

/**
 * Truncated hip: slopes from the ring up to the ring scaled toward its widest point, with a flat top.
 * Returns the rise, or null when the scaled ring is not usable (the caller falls back to a parapet).
 */
export function addHip(mesh: RoofMesh, ring: Ring, y: number, maxRise = HIP_RISE_MAX_M): number | null {
  const fit = hipFit(ring, maxRise);
  if (!fit) return null;
  drawHip(mesh, ring, fit, y);
  return fit.rise;
}

type HipFit = { inner: Ring; rise: number; top: [number, number, number][] };
const hipMemo = new WeakMap<Ring, Map<number, HipFit | null>>();

/** The hip's inset ring and rise for a rise cap, or null. Memoised per ring: the trim search asks again at every level. */
function hipFit(ring: Ring, maxRise: number): HipFit | null {
  let byCap = hipMemo.get(ring);
  if (!byCap) {
    byCap = new Map();
    hipMemo.set(ring, byCap);
  }
  if (byCap.has(maxRise)) return byCap.get(maxRise) as HipFit | null;
  const r = computeHipFit(ring, maxRise);
  byCap.set(maxRise, r);
  return r;
}

function computeHipFit(ring: Ring, maxRise: number): HipFit | null {
  const c = bestInterior(ring);
  if (!c) return null;
  // Task 5.5 C1: the flat top is the ring inset by `run` metres, so every slope has the same pitch (MIN_PITCH_DEG).
  const full = Math.min(HIP_INSET_SHARE * c.clearance, Math.min(maxRise, HIP_RISE_MAX_M) / TAN_MIN_PITCH);
  const prepared = prepareRing(ring, false);
  // Roof-read fix: a ring whose full inset does not fit (a notch, a concave corner) retries with a shorter run
  // at the same pitch, instead of falling back to a parapet.
  for (const step of HIP_RUN_STEPS) {
    const run = full * step;
    const rise = run * TAN_MIN_PITCH;
    if (rise < HIP_RISE_MIN_M) return null;
    const inner = insetPrepared(prepared, run);
    if (!inner || inner.length !== ring.length || isSelfIntersecting(inner) || !innerFits(inner, ring)) continue;
    return { inner, rise, top: chunk3(triangulateRing(inner)) };
  }
  return null;
}

/** Whether every ring vertex is visible from the interior point (no ring edge blocks a sight line). Memoised per ring. */
const starMemo = new WeakMap<Ring, boolean>();
function starShaped(ring: Ring, c: Point): boolean {
  const hit = starMemo.get(ring);
  if (hit !== undefined) return hit;
  const n = ring.length;
  let ok = true;
  for (let i = 0; ok && i < n; i++) {
    const v = ring[i] as Point;
    for (let j = 0; j < n; j++) {
      if (j === i || (j + 1) % n === i) continue;
      if (segmentsIntersect(c, v, ring[j] as Point, ring[(j + 1) % n] as Point)) {
        ok = false;
        break;
      }
    }
  }
  starMemo.set(ring, ok);
  return ok;
}

/**
 * Roof-read fix, last resort before a parapet: a pyramid from the roomiest interior point to every edge, for a ring
 * the hip's inset cannot handle (notched or L-shaped). Needs the ring to be star-shaped from that point. The nearest
 * edge has the minimum pitch, the others are shallower. Returns the apex rise, or null.
 */
export function addPyramid(mesh: RoofMesh, ring: Ring, y: number, maxRise = HIP_RISE_MAX_M): number | null {
  const c = bestInterior(ring);
  if (!c) return null;
  const rise = Math.min(maxRise, HIP_RISE_MAX_M, TAN_MIN_PITCH * c.clearance);
  if (rise < HIP_RISE_MIN_M) return null;
  const n = ring.length;
  if (!starShaped(ring, c.point)) return null;
  const apex = scenePoint(c.point, y + rise);
  for (let k = 0; k < n; k++) {
    const a = scenePoint(ring[k] as Point, y);
    const b = scenePoint(ring[(k + 1) % n] as Point, y);
    mesh.tri(a, b, apex, below(a), FACTOR_SLOPE, [1, 1, 0]);
  }
  return rise;
}

function drawHip(mesh: RoofMesh, ring: Ring, fit: HipFit, y: number): void {
  const { inner, rise } = fit;
  const n = ring.length;
  const yt = y + rise;
  for (let k = 0; k < n; k++) {
    const p = ring[k] as Point;
    const q = ring[(k + 1) % n] as Point;
    const ip = inner[k] as Point;
    const iq = inner[(k + 1) % n] as Point;
    const a = scenePoint(p, y);
    const b = scenePoint(q, y);
    const d = scenePoint(ip, yt);
    const e = scenePoint(iq, yt);
    mesh.tri(a, b, e, below(a), FACTOR_SLOPE, [1, 1, 0]);
    mesh.tri(a, e, d, below(a), FACTOR_SLOPE, [1, 0, 0]);
  }
  for (const [i, j, k] of fit.top) {
    const a = scenePoint(inner[i] as Point, yt);
    mesh.tri(a, scenePoint(inner[j] as Point, yt), scenePoint(inner[k] as Point, yt), below(a), FACTOR_TRIM);
  }
}
