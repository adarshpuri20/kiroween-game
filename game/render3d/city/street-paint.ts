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

/** Dashes along `sub` (already trimmed); `padStart` and `padEnd` keep them clear of crosswalks. */
export function appendDashes(buf: Buf, sub: readonly Pt[], padStart: number, padEnd: number): void {
  const cum = arcLengths(sub);
  const total = cum[cum.length - 1] as number;
  const len = total - padStart - padEnd;
  for (const [a, b] of dashRanges(len)) {
    paintPiece(buf, sub, cum, padStart + a, padStart + b, 0, DASH_WIDTH_M / 2, MARKING_Y, DetailClass.MARKING);
  }
}

/** Centres of the crosswalk stripes across the carriageway (evenly spread between the kerbs). */
export function crosswalkCentres(): number[] {
  const pitch = (2 * CARRIAGEWAY_HALF_M) / CROSSWALK_STRIPES;
  return Array.from({ length: CROSSWALK_STRIPES }, (_, j) => -CARRIAGEWAY_HALF_M + (j + 0.5) * pitch);
}

/** A crosswalk 10 to 12 m from the junction, on the arm that starts (or ends) there. */
export function appendCrosswalk(buf: Buf, full: readonly Pt[], atStart: boolean): void {
  const cum = arcLengths(full);
  const total = cum[cum.length - 1] as number;
  if (total < CROSSWALK_MIN_ARM_M) return;
  const s0 = atStart ? CROSSWALK_FROM_M : total - CROSSWALK_TO_M;
  const s1 = atStart ? CROSSWALK_TO_M : total - CROSSWALK_FROM_M;
  for (const c of crosswalkCentres()) {
    paintPiece(buf, full, cum, s0, s1, c, CROSSWALK_STRIPE_WIDTH_M / 2, CROSSWALK_Y, DetailClass.CROSSWALK);
  }
}
