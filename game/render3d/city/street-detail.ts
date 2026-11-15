// Street detail: kerbs, sidewalks, junction corners, dead-end caps, lane markings and crosswalks.
// Kerbs, markings and crosswalks go to one `detail` buffer (one mesh, vertex classes); sidewalks go to
// their own buffer. Pure geometry, no Three.js. Scene_Space (x east, y up, z = -y).
import { appendCorner, KERB_HEIGHT_M, KERB_INNER_M, KERB_OUTER_M, WALK_OUTER_M } from "./street-corners";
import { appendCrosswalk, appendDashes, CROSSWALK_CLEAR_M, CROSSWALK_MIN_ARM_M } from "./street-paint";
import { planJunctions, type PlanItem } from "./street-junctions";
import { arcLengths, DetailClass, newBuf, quad, strip, trimPolyline, type Buf, type Pt, type V3 } from "./strip";

const Y = KERB_HEIGHT_M;
const END_KERB_M = 0.4;
const END_WALK_M = 3;

export type StreetParts = { walk: Buf; detail: Buf };

/** Kerb top, kerb face and sidewalk along `sub`, on both sides. */
function appendCrossSection(walk: Buf, detail: Buf, sub: readonly Pt[]): void {
  for (const side of [1, -1]) {
    strip(walk, sub, side * KERB_OUTER_M, side * WALK_OUTER_M, Y, Y, 0);
    strip(detail, sub, side * KERB_INNER_M, side * KERB_OUTER_M, Y, Y, DetailClass.KERB_TOP);
    strip(detail, sub, side * KERB_INNER_M, side * KERB_INNER_M, 0, Y, DetailClass.KERB_FACE);
  }
}

/** A square end cap beyond the last point `e` of a dead end whose outward direction is (ux, uz). */
function appendEndCap(walk: Buf, detail: Buf, e: Pt, ux: number, uz: number): void {
  const at = (lat: number, d: number, y: number): V3 => [e.x - uz * lat + ux * d, y, e.z + ux * lat + uz * d];
  const k = END_KERB_M;
  const w = END_WALK_M;
  quad(detail, at(-KERB_OUTER_M, 0, Y), at(KERB_OUTER_M, 0, Y), at(KERB_OUTER_M, k, Y), at(-KERB_OUTER_M, k, Y), DetailClass.KERB_TOP);
  quad(detail, at(-KERB_INNER_M, 0, 0), at(KERB_INNER_M, 0, 0), at(KERB_INNER_M, 0, Y), at(-KERB_INNER_M, 0, Y), DetailClass.KERB_FACE);
  quad(walk, at(-KERB_OUTER_M, k, Y), at(KERB_OUTER_M, k, Y), at(KERB_OUTER_M, w, Y), at(-KERB_OUTER_M, w, Y), 0);
  for (const side of [1, -1]) {
    quad(walk, at(side * KERB_OUTER_M, 0, Y), at(side * WALK_OUTER_M, 0, Y), at(side * WALK_OUTER_M, w, Y), at(side * KERB_OUTER_M, w, Y), 0);
  }
}

function outward(pts: readonly Pt[], atStart: boolean): { e: Pt; ux: number; uz: number } {
  const e = (atStart ? pts[0] : pts[pts.length - 1]) as Pt;
  const o = (atStart ? pts[1] : pts[pts.length - 2]) as Pt;
  const len = Math.max(1e-9, Math.hypot(e.x - o.x, e.z - o.z));
  return { e, ux: (e.x - o.x) / len, uz: (e.z - o.z) / len };
}

export function buildStreetParts(items: readonly PlanItem[]): StreetParts {
  const walk = newBuf();
  const detail = newBuf();
  const plan = planJunctions(items);
  items.forEach((item, i) => {
    const pts = item.pts;
    if (pts.length < 2) return;
    const sub = trimPolyline(pts, plan.trimStart[i] as number, plan.trimEnd[i] as number);
    if (sub) appendCrossSection(walk, detail, sub);
    const total = (arcLengths(pts).at(-1) as number);
    const crossStart = (plan.degStart[i] as number) >= 3 && total >= CROSSWALK_MIN_ARM_M;
    const crossEnd = (plan.degEnd[i] as number) >= 3 && total >= CROSSWALK_MIN_ARM_M;
    if (sub) appendDashes(detail, sub, crossStart ? CROSSWALK_CLEAR_M : 0, crossEnd ? CROSSWALK_CLEAR_M : 0);
    if (crossStart) appendCrosswalk(detail, pts, true);
    if (crossEnd) appendCrosswalk(detail, pts, false);
    if (plan.degStart[i] === 1) {
      const o = outward(pts, true);
      appendEndCap(walk, detail, o.e, o.ux, o.uz);
    }
    if (plan.degEnd[i] === 1) {
      const o = outward(pts, false);
      appendEndCap(walk, detail, o.e, o.ux, o.uz);
    }
  });
  for (const c of plan.corners) appendCorner(c, detail, walk);
  return { walk, detail };
}
