// Junction planning for the street detail: which corridor ends are trimmed, by how much, and which
// pairs of neighbouring arms get a corner patch. Pure, no Three.js.
import { arcLengths, EPS, pointAt, type Pt } from "./strip";

/** Kerb, sidewalk and marking strips start at least this far (m) from a junction of degree 3 or more. */
export const JUNCTION_CLEAR_M = 10;
/** Outer edge of the sidewalk, metres from the centreline. */
const OUTER_M = 14;
/** A corridor never loses more than this share of its length to one end. */
const MAX_TRIM_SHARE = 0.45;
const STRAIGHT_TOL = 0.05;

/** `treatArcs`: bone positions as arc lengths along the full polyline, ascending. */
export type PlanItem = { pts: Pt[]; from?: number; to?: number; treatArcs?: number[] };

/** One corridor end at a junction of degree 3 or more, after trimming. */
export type Arm = {
  item: number;
  atStart: boolean;
  /** Junction point (the corridor's end point). */
  jx: number;
  jz: number;
  /** Trimmed end point on the centreline and the unit direction away from the junction. */
  ex: number;
  ez: number;
  ux: number;
  uz: number;
  trim: number;
  angle: number;
};

export type Corner = { a: Arm; b: Arm; delta: number; jx: number; jz: number; bisX: number; bisZ: number };

export type JunctionPlan = {
  trimStart: number[];
  trimEnd: number[];
  /** Degree of the junction at each corridor's start and end (0 when the corridor has no ids). */
  degStart: number[];
  degEnd: number[];
  corners: Corner[];
};

function endInfo(pts: readonly Pt[], atStart: boolean): { p: Pt; cum: number[]; total: number } {
  const cum = arcLengths(pts);
  return { p: (atStart ? pts[0] : pts[pts.length - 1]) as Pt, cum, total: cum[cum.length - 1] as number };
}

/** Arc position (from the start of the polyline) of the point `s` metres from the given end. */
function arcFrom(total: number, atStart: boolean, s: number): number {
  return atStart ? s : total - s;
}

function neededTrim(delta: number): number {
  if (delta <= 0.02) return Infinity;
  if (delta < Math.PI - STRAIGHT_TOL) return OUTER_M / Math.tan(delta / 2);
  return 0;
}

export function planJunctions(items: readonly PlanItem[]): JunctionPlan {
  const n = items.length;
  const plan: JunctionPlan = {
    trimStart: new Array<number>(n).fill(0),
    trimEnd: new Array<number>(n).fill(0),
    degStart: new Array<number>(n).fill(0),
    degEnd: new Array<number>(n).fill(0),
    corners: [],
  };
  const degree = new Map<number, number>();
  const ends = new Map<number, { item: number; atStart: boolean }[]>();
  items.forEach((it, i) => {
    if (it.from === undefined || it.to === undefined || it.pts.length < 2) return;
    for (const [id, atStart] of [[it.from, true], [it.to, false]] as const) {
      degree.set(id, (degree.get(id) ?? 0) + 1);
      const list = ends.get(id) ?? [];
      list.push({ item: i, atStart });
      ends.set(id, list);
    }
  });
  items.forEach((it, i) => {
    if (it.from !== undefined) plan.degStart[i] = degree.get(it.from) ?? 0;
    if (it.to !== undefined) plan.degEnd[i] = degree.get(it.to) ?? 0;
  });

  const ids = [...ends.keys()].sort((a, b) => a - b);
  for (const id of ids) {
    const list = ends.get(id) as { item: number; atStart: boolean }[];
    if (list.length < 3) continue;
    // Raw arms: direction measured towards the point 10 m (or half the corridor) along the corridor.
    const raw = list.map((e) => {
      const pts = (items[e.item] as PlanItem).pts;
      const { p, cum, total } = endInfo(pts, e.atStart);
      const look = pointAt(pts, cum, arcFrom(total, e.atStart, Math.min(JUNCTION_CLEAR_M, total / 2)));
      return { ...e, p, total, angle: Math.atan2(look.z - p.z, look.x - p.x) };
    });
    raw.sort((a, b) => a.angle - b.angle || a.item - b.item || Number(b.atStart) - Number(a.atStart));
    const m = raw.length;
    const gap = raw.map((r, i) => {
      const next = raw[(i + 1) % m] as (typeof raw)[number];
      const d = (((next.angle - r.angle) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
      return d;
    });
    const arms: Arm[] = raw.map((r, i) => {
      const need = Math.max(JUNCTION_CLEAR_M, neededTrim(gap[i] as number), neededTrim(gap[(i + m - 1) % m] as number));
      const trim = Math.min(need, MAX_TRIM_SHARE * r.total);
      const pts = (items[r.item] as PlanItem).pts;
      const cum = arcLengths(pts);
      const at = pointAt(pts, cum, arcFrom(r.total, r.atStart, trim));
      const sign = r.atStart ? 1 : -1;
      const len = Math.max(EPS, Math.hypot(at.dx, at.dz));
      if (r.atStart) plan.trimStart[r.item] = trim;
      else plan.trimEnd[r.item] = trim;
      return {
        item: r.item, atStart: r.atStart, jx: r.p.x, jz: r.p.z, ex: at.x, ez: at.z,
        ux: (sign * at.dx) / len, uz: (sign * at.dz) / len, trim, angle: r.angle,
      };
    });
    for (let i = 0; i < m; i++) {
      const a = arms[i] as Arm;
      const b = arms[(i + 1) % m] as Arm;
      const delta = gap[i] as number;
      if (delta <= 0.02) continue;
      const mid = a.angle + delta / 2;
      plan.corners.push({
        a, b, delta, jx: (a.jx + b.jx) / 2, jz: (a.jz + b.jz) / 2, bisX: Math.cos(mid), bisZ: Math.sin(mid),
      });
    }
  }
  return plan;
}
