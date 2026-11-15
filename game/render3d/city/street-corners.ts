// Junction corner patches: a kerb return arc (4 segments) with its sidewalk wedge, one per pair of
// neighbouring arms at a junction of degree 3 or more. Pure, no Three.js.
import type { Corner } from "./street-junctions";
import { DetailClass, ladder, type Buf, type V3 } from "./strip";

export const KERB_INNER_M = 10.6;
export const KERB_OUTER_M = 12.4;
export const WALK_OUTER_M = 14;
export const KERB_HEIGHT_M = 0.2;
const ARC_SEGMENTS = 4;
const STRAIGHT_TOL = 0.05;
/** On a reflex gap the arc passes this far (m) beyond the lateral offset, along the bisector. */
const REFLEX_BULGE_M = 3;

type P2 = readonly [number, number];

function lerp2(a: P2, b: P2, t: number): P2 {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}

/** Points along the corner edge at lateral offset `r`: A's edge, then B's edge, joined by an arc or a chord. */
export function cornerRow(c: Corner, r: number, y: number): V3[] {
  const { a, b } = c;
  // A's side facing B is its left (+n), B's side facing A is its right (-n); n = (-uz, ux).
  const pa: P2 = [a.ex - a.uz * r, a.ez + a.ux * r];
  const pb: P2 = [b.ex + b.uz * r, b.ez - b.ux * r];
  let control: P2 | null = null;
  if (c.delta < Math.PI - STRAIGHT_TOL) {
    const cross = a.ux * b.uz - a.uz * b.ux;
    if (Math.abs(cross) > 1e-6) {
      // Near-parallel arms on a short corridor (trim capped) meet far away and ran into the sky (F1): clamp s
      // to +-2 * WALK_OUTER_M (both signs occur), which also keeps every row 5 points.
      const m = 2 * WALK_OUTER_M;
      const s = Math.max(-m, Math.min(m, ((pb[0] - pa[0]) * b.uz - (pb[1] - pa[1]) * b.ux) / cross));
      control = [pa[0] + a.ux * s, pa[1] + a.uz * s];
    }
  } else if (c.delta > Math.PI + STRAIGHT_TOL) {
    const rr = r + REFLEX_BULGE_M;
    const target: P2 = [c.jx + c.bisX * rr, c.jz + c.bisZ * rr];
    control = [2 * target[0] - (pa[0] + pb[0]) / 2, 2 * target[1] - (pa[1] + pb[1]) / 2];
  }
  const out: V3[] = [];
  if (!control) {
    out.push([pa[0], y, pa[1]], [pb[0], y, pb[1]]);
    return out;
  }
  for (let k = 0; k <= ARC_SEGMENTS; k++) {
    const t = k / ARC_SEGMENTS;
    const p = lerp2(lerp2(pa, control, t), lerp2(control, pb, t), t);
    out.push([p[0], y, p[1]]);
  }
  return out;
}

/** Kerb top and face go to `detail`, the sidewalk wedge to `walk`. */
export function appendCorner(c: Corner, detail: Buf, walk: Buf): void {
  const y = KERB_HEIGHT_M;
  const inner = cornerRow(c, KERB_INNER_M, y);
  const outer = cornerRow(c, KERB_OUTER_M, y);
  const outerWalk = cornerRow(c, WALK_OUTER_M, y);
  ladder(detail, inner, outer, DetailClass.KERB_TOP);
  ladder(detail, cornerRow(c, KERB_INNER_M, 0), inner, DetailClass.KERB_FACE);
  ladder(walk, outer, outerWalk, 0);
}
