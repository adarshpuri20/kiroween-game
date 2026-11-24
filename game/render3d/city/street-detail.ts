// Street detail: kerbs, sidewalks, junction corners, dead-end caps, lane markings and crosswalks.
// Kerbs, markings and crosswalks go to one `detail` buffer (one mesh, vertex classes); sidewalks go to
// their own buffer. Pure geometry, no Three.js. Scene_Space (x east, y up, z = -y).
import { appendCorner, KERB_HEIGHT_M, KERB_INNER_M, KERB_OUTER_M, WALK_OUTER_M } from "./street-corners";
import {
  appendCrosswalk, appendDashes, CROSSWALK_CLEAR_M, CROSSWALK_CLEARANCE_M, CROSSWALK_FROM_M, CROSSWALK_MIN_ARM_M,
  CROSSWALK_TO_M, crosswalkWindow, POWERUP_CLEARANCE_M, quadsClear, type KeepOut,
} from "./street-paint";
import { appendEndBarrier } from "./end-barrier";
import { planJunctions, type PlanItem } from "./street-junctions";
import { arcLengths, DetailClass, newBuf, pointAt, quad, strip, trimPolyline, type Buf, type Pt, type V3 } from "./strip";

const Y = KERB_HEIGHT_M;
const END_KERB_M = 0.4;
const END_WALK_M = 3;

/** Crosswalks moved past bones or dropped; dashes dropped by the planar check (bends, power-ups). */
export type PaintStats = {
  crosswalksSlid: number; crosswalksDropped: number; dashesDropped: number;
  /** Portal pads with no bone-free spot (the end then keeps no pad). */
  portalPadsDropped: number;
};

/** Portal pad (task 8.15): three nested chevrons pointing outward, flat paint across the carriageway. */
export const PORTAL_Y = 0.014;
export const PORTAL_CHEVRONS = 3;
/** Chevron arm reach across the street (m, each side) and how far an arm trails back from the tip. */
export const PORTAL_ARM_M = 7;
export const PORTAL_SETBACK_M = 3.5;
export const PORTAL_THICKNESS_M = 1;
export const PORTAL_PITCH_M = 2;
/** The pad's frontmost tip starts this far inside the street end, and may slide inward this far to clear bones. */
/** Metres from the frontmost tip to the far edge of the last arm along the street. */
const PORTAL_DEPTH_M = (PORTAL_CHEVRONS - 1) * PORTAL_PITCH_M + PORTAL_SETBACK_M + PORTAL_THICKNESS_M;
const PORTAL_START_M = 1;
const PORTAL_MAX_SLIDE_M = 30;
const PORTAL_SLIDE_STEP_M = 0.5;
/** A crosswalk slides at most this far past CROSSWALK_FROM_M (one bone period), in steps of this size. */
const CROSSWALK_MAX_SLIDE_M = 12;
const CROSSWALK_SLIDE_STEP_M = 0.5;
export type StreetParts = { walk: Buf; detail: Buf; stats: PaintStats };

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

/**
 * The portal pad at street end `e` (outward direction (ux, uz)), its frontmost tip `inset` metres inside the end.
 * Six quads (12 triangles). Returns false and writes nothing when a quad is within a keep-out radius.
 */
function appendPortalPad(detail: Buf, e: Pt, ux: number, uz: number, inset: number, keep: readonly KeepOut[]): boolean {
  const at = (lat: number, d: number): V3 => [e.x - uz * lat + ux * d, PORTAL_Y, e.z + ux * lat + uz * d];
  const m = detail.cls.length;
  const pos = detail.pos.length;
  const idx = detail.idx.length;
  for (let k = 0; k < PORTAL_CHEVRONS; k++) {
    const tip = -inset - k * PORTAL_PITCH_M;
    for (const side of [1, -1]) {
      quad(
        detail, at(0, tip), at(side * PORTAL_ARM_M, tip - PORTAL_SETBACK_M),
        at(side * PORTAL_ARM_M, tip - PORTAL_SETBACK_M - PORTAL_THICKNESS_M), at(0, tip - PORTAL_THICKNESS_M),
        DetailClass.PORTAL,
      );
    }
  }
  if (quadsClear(detail, m, keep)) return true;
  detail.pos.length = pos;
  detail.idx.length = idx;
  detail.cls.length = m;
  return false;
}

/** The pad at the first inset (sliding inward past bones) where it clears `keep`; null when none does. */
function placePortalPad(detail: Buf, e: Pt, ux: number, uz: number, keep: readonly KeepOut[]): number | null {
  for (let s = PORTAL_START_M; s <= PORTAL_START_M + PORTAL_MAX_SLIDE_M; s += PORTAL_SLIDE_STEP_M) {
    if (appendPortalPad(detail, e, ux, uz, s, keep)) return s;
  }
  return null;
}

function outward(pts: readonly Pt[], atStart: boolean): { e: Pt; ux: number; uz: number } {
  const e = (atStart ? pts[0] : pts[pts.length - 1]) as Pt;
  const o = (atStart ? pts[1] : pts[pts.length - 2]) as Pt;
  const len = Math.max(1e-9, Math.hypot(e.x - o.x, e.z - o.z));
  return { e, ux: (e.x - o.x) / len, uz: (e.z - o.z) / len };
}

/** `powerUps`: power-up centres in Scene_Space; paint keeps POWERUP_CLEARANCE_M from them. */
export function buildStreetParts(
  items: readonly PlanItem[], powerUps: readonly Pt[] = [], portalJunctions: ReadonlySet<number> = new Set(),
  endCapJunctions: ReadonlySet<number> = new Set(),
): StreetParts {
  const walk = newBuf();
  const detail = newBuf();
  const plan = planJunctions(items);
  const stats: PaintStats = { crosswalksSlid: 0, crosswalksDropped: 0, dashesDropped: 0, portalPadsDropped: 0 };
  // Every bone and power-up in the plane: paint keeps its distance from them across bends and from other corridors.
  const keep: KeepOut[] = powerUps.map((p) => ({ x: p.x, z: p.z, r: POWERUP_CLEARANCE_M }));
  for (const item of items) {
    if (item.pts.length < 2 || !item.treatArcs) continue;
    const cum = arcLengths(item.pts);
    for (const a of item.treatArcs) {
      const p = pointAt(item.pts, cum, a);
      keep.push({ x: p.x, z: p.z, r: CROSSWALK_CLEARANCE_M });
    }
  }
  /** First bone-free window from `arcs` (from the junction) whose stripes also pass the planar check; null if none. */
  const placeCrosswalk = (pts: readonly Pt[], total: number, arcs: readonly number[], atStart: boolean): number | null => {
    let s = crosswalkWindow(total, arcs);
    while (s !== null && s < CROSSWALK_FROM_M + CROSSWALK_MAX_SLIDE_M) {
      if (appendCrosswalk(detail, pts, atStart, s, keep)) return s;
      s = crosswalkWindow(total, arcs, s + CROSSWALK_SLIDE_STEP_M);
    }
    return null;
  };
  items.forEach((item, i) => {
    const pts = item.pts;
    if (pts.length < 2) return;
    const sub = trimPolyline(pts, plan.trimStart[i] as number, plan.trimEnd[i] as number);
    if (sub) appendCrossSection(walk, detail, sub);
    const total = (arcLengths(pts).at(-1) as number);
    const crossStart = (plan.degStart[i] as number) >= 3 && total >= CROSSWALK_MIN_ARM_M;
    const crossEnd = (plan.degEnd[i] as number) >= 3 && total >= CROSSWALK_MIN_ARM_M;
    const arcs = item.treatArcs ?? [];
    // Crosswalk start arcs, measured from each junction; null when the arm has no clear window.
    const fromStart = crossStart ? placeCrosswalk(pts, total, arcs, true) : null;
    const fromEnd = crossEnd ? placeCrosswalk(pts, total, arcs.map((a) => total - a).reverse(), false) : null;
    if (crossStart && fromStart === null) stats.crosswalksDropped++;
    if (crossEnd && fromEnd === null) stats.crosswalksDropped++;
    if (fromStart !== null && fromStart > CROSSWALK_FROM_M) stats.crosswalksSlid++;
    if (fromEnd !== null && fromEnd > CROSSWALK_FROM_M) stats.crosswalksSlid++;
    // Pads and end caps first, so dashes can keep clear of a pad (arc ranges in the full-polyline frame).
    const padRanges: [number, number][] = [];
    for (const atStart of [true, false]) {
      if ((atStart ? plan.degStart[i] : plan.degEnd[i]) !== 1) continue;
      const o = outward(pts, atStart);
      const junction = atStart ? item.from : item.to;
      if (junction !== undefined && portalJunctions.has(junction)) {
        // A portal end is open: a chevron pad replaces the square end cap.
        const inset = placePortalPad(detail, o.e, o.ux, o.uz, keep);
        if (inset === null) stats.portalPadsDropped++;
        else {
          const depth = inset + PORTAL_DEPTH_M + CROSSWALK_CLEAR_M;
          padRanges.push(atStart ? [0, depth] : [total - depth, total]);
        }
      } else {
        appendEndCap(walk, detail, o.e, o.ux, o.uz);
        // An End_Cap (unpaired Edge_End) also gets a visible fence across the street (criterion 2.16).
        if (junction !== undefined && endCapJunctions.has(junction)) appendEndBarrier(detail, o.e, o.ux, o.uz);
      }
    }
    if (sub) {
      const trim = plan.trimStart[i] as number;
      const keepOut: [number, number][] = padRanges.map(([a, b]): [number, number] => [a - trim, b - trim]);
      const w = CROSSWALK_TO_M - CROSSWALK_FROM_M;
      if (fromStart !== null) keepOut.push([fromStart - CROSSWALK_CLEAR_M - trim, fromStart + w + CROSSWALK_CLEAR_M - trim]);
      if (fromEnd !== null) keepOut.push([total - fromEnd - w - CROSSWALK_CLEAR_M - trim, total - fromEnd + CROSSWALK_CLEAR_M - trim]);
      stats.dashesDropped += appendDashes(
        detail, sub, crossStart ? CROSSWALK_CLEAR_M : 0, crossEnd ? CROSSWALK_CLEAR_M : 0,
        arcs.map((a) => a - trim), keepOut, keep,
      );
    }
  });
  for (const c of plan.corners) appendCorner(c, detail, walk);
  return { walk, detail, stats };
}
