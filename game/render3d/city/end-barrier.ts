// End_Cap barrier (maze-dual-carriageway-and-wraps task 3.11.1, criterion 2.16): a low orange fence across the
// street end, so a capped road end is never invisible. Merged into the existing streetDetail buffer (class
// DetailClass.BARRIER), so it adds no draw call. Pure geometry, no Three.js. Scene_Space (x east, y up, z = -y).
import { quad, DetailClass, STREET_WIDTH, type Buf, type Pt, type V3 } from "./strip";

/** The fence stands this far inside the street end (its centre line), in metres. */
export const BARRIER_INSET_M = 0.9;
/** Rail and post thickness along the street, rail height band, post height and post width (m). */
export const BARRIER_THICK_M = 0.6;
export const BARRIER_RAIL_Y0 = 0.7;
export const BARRIER_RAIL_Y1 = 1.0;
export const BARRIER_POST_H = 1.2;
export const BARRIER_POSTS = 5;
/** The fence spans the whole street width, perpendicular to the street. */
export const BARRIER_SPAN_M = STREET_WIDTH;
/** Triangles per box: top and four sides. */
export const BOX_TRIANGLES = 10;

/** An axis-aligned box in the street frame: lateral l0..l1, depth d0..d1 (outward positive), height y0..y1. */
function box(
  buf: Buf, at: (lat: number, d: number, y: number) => V3,
  l0: number, l1: number, d0: number, d1: number, y0: number, y1: number,
): void {
  const c = DetailClass.BARRIER;
  quad(buf, at(l0, d0, y1), at(l1, d0, y1), at(l1, d1, y1), at(l0, d1, y1), c);
  quad(buf, at(l0, d0, y0), at(l1, d0, y0), at(l1, d0, y1), at(l0, d0, y1), c);
  quad(buf, at(l0, d1, y0), at(l1, d1, y0), at(l1, d1, y1), at(l0, d1, y1), c);
  quad(buf, at(l0, d0, y0), at(l0, d1, y0), at(l0, d1, y1), at(l0, d0, y1), c);
  quad(buf, at(l1, d0, y0), at(l1, d1, y0), at(l1, d1, y1), at(l1, d0, y1), c);
}

/**
 * The barrier at street end `e` (the corridor's last vertex) whose outward street direction is (ux, uz), the
 * tangent of the last segment. The long axis is that tangent rotated 90 degrees: one rail across the full street
 * width on BARRIER_POSTS evenly spaced posts. Deterministic; always writes the same geometry for the same input.
 */
export function appendEndBarrier(buf: Buf, e: Pt, ux: number, uz: number): void {
  const at = (lat: number, d: number, y: number): V3 => [e.x - uz * lat + ux * d, y, e.z + ux * lat + uz * d];
  const half = BARRIER_SPAN_M / 2;
  const d1 = -BARRIER_INSET_M + BARRIER_THICK_M / 2;
  const d0 = -BARRIER_INSET_M - BARRIER_THICK_M / 2;
  box(buf, at, -half, half, d0, d1, BARRIER_RAIL_Y0, BARRIER_RAIL_Y1);
  const w = BARRIER_THICK_M;
  for (let k = 0; k < BARRIER_POSTS; k++) {
    const c = -half + (k * BARRIER_SPAN_M) / (BARRIER_POSTS - 1);
    const l0 = Math.max(-half, c - w / 2);
    const l1 = Math.min(half, c + w / 2);
    box(buf, at, l0, l1, d0, d1, 0, BARRIER_POST_H);
  }
}
