/**
 * Corner turrets, spires and bell towers, plus the per-building roof assembly
 * (visual-gothic-tracking task 5.2, Requirements 4.2, 4.3, 4.4, 4.8, 4.11). Original designs: no real
 * landmark. Pure and deterministic; every choice comes from the plan and the `variant` hash.
 */
import { cleanRing } from "./facade-ring";
import { addGable, addHip, addParapet, addPyramid } from "./roof-gothic";
import { bestInterior, clearance, minAreaRect } from "./roof-frame";
import { FACTOR_SLOPE, FACTOR_TRIM, addBox, addFrustum, scenePoint } from "./roof-mesh";
import type { RoofMesh, Vec3 } from "./roof-mesh";
import type { RoofPlan } from "./roof-style";
import { pointInRing, ringArea } from "./ring";
import type { Point, Ring } from "./ring";

export const TURRET_RADIUS_M = 2.2;
export const TURRET_CAP_RADIUS_M = 2.5;
export const TURRET_HEIGHT_M = 6;
/** Task 5.5 C1 [was 5]: at least 1.5 x (turret radius x 2) = 6.6 m; the cap radius gives 1.5 x 2 x 2.5 = 7.5 m. */
export const TURRET_CAP_HEIGHT_M = 7.9; // task 8.2 fold-in [was 7.5]: 6 + 7.9 = 13.9 m, under the 14 m limit
/** Tallest a tower may stand above the wall top (the design's spire rise). */
export const TOWER_MAX_RISE_M = 14;
/** Task 5.5 C1 [was 6]: a tower stands at least this far above the roofline of its base roof. */
export const TOWER_MIN_RISE_M = 8;
/** Towers start this far below their base so they sit in a sloped roof without a gap. */
const EMBED_M = 1.5;
const SPIRE_HALF_M = 1.5;
const BELL_SLAB_HALF_M = 2.3;
const BELL_CAP_HALF_M = 2.4;
/** Distance from a tower's axis to its farthest corner. */
export const SPIRE_REACH_M = 2.2;
export const BELL_REACH_M = BELL_CAP_HALF_M * Math.SQRT2;

/** Up to `count` turret centres on convex corners, sharpest corner first, the second as far from the first as possible. */
export function turretSites(ring: Ring, count: number): Point[] {
  if (count <= 0) return [];
  let byCount = turretMemo.get(ring);
  if (!byCount) {
    byCount = new Map();
    turretMemo.set(ring, byCount);
  }
  let hit = byCount.get(count);
  if (!hit) {
    hit = computeTurretSites(ring, count);
    byCount.set(count, hit);
  }
  return hit;
}

// Memos keyed by ring identity (the trim search draws a building at up to seven levels). Results are only read.
const turretMemo = new WeakMap<Ring, Map<number, Point[]>>();
const towerMemo = new WeakMap<Ring, Map<string, Point | null>>();
const cleanMemo = new WeakMap<Ring, Ring>();

function computeTurretSites(ring: Ring, count: number): Point[] {
  const n = ring.length;
  const cands: { c: Point; theta: number; i: number }[] = [];
  for (let i = 0; i < n; i++) {
    const v = ring[i] as Point;
    const a = ring[(i + n - 1) % n] as Point;
    const b = ring[(i + 1) % n] as Point;
    const e1: Point = [a[0] - v[0], a[1] - v[1]];
    const e2: Point = [b[0] - v[0], b[1] - v[1]];
    const l1 = Math.hypot(e1[0], e1[1]);
    const l2 = Math.hypot(e2[0], e2[1]);
    if (l1 < 1e-6 || l2 < 1e-6) continue;
    const turn = (v[0] - a[0]) * (b[1] - v[1]) - (v[1] - a[1]) * (b[0] - v[0]);
    if (turn <= 1e-9) continue; // reflex or straight
    const cosT = (e1[0] * e2[0] + e1[1] * e2[1]) / (l1 * l2);
    const theta = Math.acos(Math.max(-1, Math.min(1, cosT)));
    const half = Math.sin(theta / 2);
    if (half < 1e-3) continue;
    const bx = e1[0] / l1 + e2[0] / l2;
    const by = e1[1] / l1 + e2[1] / l2;
    const bl = Math.hypot(bx, by);
    if (bl < 1e-9) continue;
    const dist = TURRET_CAP_RADIUS_M / half + 0.05;
    const c: Point = [v[0] + (bx / bl) * dist, v[1] + (by / bl) * dist];
    if (clearance(c, ring) < TURRET_CAP_RADIUS_M - 1e-6 || !pointInRing(c, ring)) continue;
    cands.push({ c, theta, i });
  }
  cands.sort((p, q) => p.theta - q.theta || p.i - q.i);
  const first = cands[0];
  if (!first) return [];
  const out: Point[] = [first.c];
  if (count >= 2) {
    let far: { c: Point; d: number } | null = null;
    for (const k of cands.slice(1)) {
      const d = Math.hypot(k.c[0] - first.c[0], k.c[1] - first.c[1]);
      if (d >= 2 * TURRET_CAP_RADIUS_M + 1 && (far === null || d > far.d)) far = { c: k.c, d };
    }
    if (far) out.push(far.c);
  }
  return out;
}

/** 8-sided drum with a conical cap: 40 triangles, rises 11 m above `y`. */
export function addTurret(mesh: RoofMesh, c: Point, y: number): void {
  const yd = y + TURRET_HEIGHT_M;
  addFrustum(mesh, c[0], c[1], y, yd, TURRET_RADIUS_M, TURRET_RADIUS_M, 8, 0, { factor: FACTOR_TRIM, edgeTop: true });
  const hint = scenePoint(c, yd + 2);
  for (let k = 0; k < 8; k++) {
    const a0 = (k / 8) * Math.PI * 2;
    const a1 = ((k + 1) / 8) * Math.PI * 2;
    const at = (r: number, a: number): Vec3 => scenePoint([c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)], yd);
    mesh.quad(at(TURRET_RADIUS_M, a0), at(TURRET_RADIUS_M, a1), at(TURRET_CAP_RADIUS_M, a1), at(TURRET_CAP_RADIUS_M, a0), hint, FACTOR_TRIM, 1);
  }
  addFrustum(mesh, c[0], c[1], yd, yd + TURRET_CAP_HEIGHT_M, TURRET_CAP_RADIUS_M, 0, 8, 0, { factor: FACTOR_SLOPE });
}

/** Square block, corner pinnacles, octagonal shaft, taper and needle: 66 triangles, `h` m tall. */
export function addSpire(mesh: RoofMesh, c: Point, ux: number, uy: number, yb: number, h: number, detail: RoofMesh = mesh): void {
  const rot = Math.atan2(uy, ux);
  const yBlock = yb + 0.22 * h;
  addBox(mesh, c[0], c[1], ux, uy, SPIRE_HALF_M, SPIRE_HALF_M, yb - EMBED_M, yBlock, { factor: FACTOR_TRIM, topCap: true });
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      const px = c[0] + ux * sx * 1.2 - uy * sy * 1.2;
      const py = c[1] + uy * sx * 1.2 + ux * sy * 1.2;
      addFrustum(detail, px, py, yBlock, yBlock + 1.2, 0.3 * Math.SQRT2, 0, 4, rot + Math.PI / 4, { factor: FACTOR_TRIM });
    }
  }
  addFrustum(mesh, c[0], c[1], yBlock, yb + 0.44 * h, 1.0, 1.0, 8, rot, { factor: FACTOR_SLOPE });
  addFrustum(mesh, c[0], c[1], yb + 0.44 * h, yb + 0.6 * h, 1.0, 0.45, 8, rot, { factor: FACTOR_SLOPE });
  addFrustum(mesh, c[0], c[1], yb + 0.6 * h, yb + h, 0.45, 0, 8, rot, { factor: FACTOR_TRIM });
}

/** Square tower, belfry slab, four posts with arch fills and a pyramid cap: 68 triangles, `h` m tall. */
export function addBellTower(mesh: RoofMesh, c: Point, ux: number, uy: number, yb: number, h: number, detail: RoofMesh = mesh): void {
  const rot = Math.atan2(uy, ux);
  const ySlab = yb + 0.34 * h;
  const yPost = ySlab + 0.4;
  const yTop = yPost + 0.26 * h;
  addBox(mesh, c[0], c[1], ux, uy, 2.0, 2.0, yb - EMBED_M, ySlab, { factor: FACTOR_SLOPE });
  addBox(mesh, c[0], c[1], ux, uy, BELL_SLAB_HALF_M, BELL_SLAB_HALF_M, ySlab, yPost, { factor: FACTOR_TRIM, topCap: true, bottomCap: true });
  const at = (su: number, sw: number): Point => [c[0] + ux * su - uy * sw, c[1] + uy * su + ux * sw];
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      const p = at(sx * 1.7, sy * 1.7);
      addBox(detail, p[0], p[1], ux, uy, 0.3, 0.3, yPost, yTop, { factor: FACTOR_TRIM });
    }
  }
  const axis = scenePoint(c, (yPost + yTop) / 2);
  for (let side = 0; side < 4; side++) {
    const a = (side * Math.PI) / 2;
    const dir: Point = [Math.cos(a), Math.sin(a)];
    const perp: Point = [-dir[1], dir[0]];
    const base: Point = [c[0] + (ux * dir[0] - uy * dir[1]) * 1.7, c[1] + (uy * dir[0] + ux * dir[1]) * 1.7];
    const along: Point = [ux * perp[0] - uy * perp[1], uy * perp[0] + ux * perp[1]];
    const p0 = scenePoint([base[0] - along[0] * 1.4, base[1] - along[1] * 1.4], yTop - 0.7);
    const p1 = scenePoint([base[0] + along[0] * 1.4, base[1] + along[1] * 1.4], yTop - 0.7);
    const p2 = scenePoint(base, yTop);
    const outside: Vec3 = [p2[0] + (base[0] - c[0]) * 5, p2[1], p2[2] - (base[1] - c[1]) * 5];
    detail.tri(p0, p1, p2, axis, FACTOR_TRIM, [0, 0, 1]);
    detail.tri(p0, p1, p2, outside, FACTOR_TRIM, [0, 0, 1]);
  }
  const capH = Math.max(0.5, yb + h - yTop);
  addFrustum(mesh, c[0], c[1], yTop, yTop + capH, BELL_CAP_HALF_M * Math.SQRT2, 0, 4, rot + Math.PI / 4, { factor: FACTOR_SLOPE, bottomCap: true });
}

/** Where a tower of the given reach fits: the roomiest interior point clear of the turrets, or null. */
export function towerSite(ring: Ring, reach: number, turrets: readonly Point[]): Point | null {
  let byKey = towerMemo.get(ring);
  if (!byKey) {
    byKey = new Map();
    towerMemo.set(ring, byKey);
  }
  const key = `${reach}|${turrets.map((t) => `${t[0]},${t[1]}`).join(";")}`;
  if (byKey.has(key)) return byKey.get(key) as Point | null;
  const avoid = turrets.map((t) => ({ c: t, r: TURRET_CAP_RADIUS_M + reach + 0.5 }));
  const best = bestInterior(ring, avoid);
  const site = best && best.clearance >= reach ? best.point : null;
  byKey.set(key, site);
  return site;
}

/**
 * Draws the base roof and reports the style actually drawn. Roof-read fix: a gable too wide for its rise cap
 * becomes a hip (not a parapet), and only a ring neither can fit falls back to a parapet.
 */
export function drawBase(
  mesh: RoofMesh, ring: Ring, y: number, want: RoofPlan["base"], maxRise: number, opts: RoofOptions = {},
): { style: RoofPlan["base"]; rise: number } {
  if (want === "gable") {
    const r = addGable(mesh, ring, y, maxRise);
    if (r !== null) return { style: "gable", rise: r };
  }
  if (want !== "parapet") {
    const r = addHip(mesh, ring, y, maxRise);
    if (r !== null) return { style: "hip", rise: r };
    const p = addPyramid(mesh, ring, y, maxRise);
    if (p !== null) return { style: "hip", rise: p };
  }
  return { style: "parapet", rise: addParapet(mesh, ring, y, opts) };
}

export type RoofInput = {
  ring: Ring;
  /** Wall height (m): the roof starts here. */
  height: number;
  plan: RoofPlan;
  /** Hash of the building, picks tower heights. */
  variant: number;
};
export type RoofOptions = {
  merlonSpacing?: number;
  merlons?: boolean;
  detail?: RoofMesh;
  inside?: (p: Point) => boolean;
  /** Called with the base style actually drawn (the trim uses it to skip identical levels). */
  onBase?: (style: RoofPlan["base"]) => void;
};

/**
 * Draws one building's whole gothic roof into `mesh` (call `mesh.setTint` first). Merlons, pinnacles and
 * belfry posts go to `opts.detail` when given (also tinted by the caller), the rest to `mesh`.
 */
export function addGothicRoof(mesh: RoofMesh, input: RoofInput, opts: RoofOptions = {}): void {
  const detail = opts.detail ?? mesh;
  let ring = cleanMemo.get(input.ring);
  if (!ring) {
    ring = cleanRing(input.ring);
    cleanMemo.set(input.ring, ring);
  }
  if (ring.length < 3 || ringArea(ring) < 1e-3 || !(input.height > 0)) return;
  const y = input.height;
  // A tower needs TOWER_MIN_RISE_M of free height under the 14 m total, so its base roof may rise only so far.
  const baseMax = input.plan.tower ? TOWER_MAX_RISE_M - TOWER_MIN_RISE_M : Infinity;
  const base = drawBase(mesh, ring, y, input.plan.base, baseMax, opts);
  opts.onBase?.(base.style);
  const rise = base.rise;
  const turrets = turretSites(ring, input.plan.turrets);
  for (const t of turrets) addTurret(mesh, t, y);
  if (input.plan.tower === null) return;
  const bell = input.plan.tower === "bell";
  const site = towerSite(ring, bell ? BELL_REACH_M : SPIRE_REACH_M, turrets);
  if (!site) return;
  const want = bell ? 11 + ((input.variant >>> 3) % 4) : 13 + (input.variant % 2); // spires 13 or 14 m [was 12 to 14]
  const h = Math.min(TOWER_MAX_RISE_M - rise, Math.max(TOWER_MIN_RISE_M, want - rise));
  const r = minAreaRect(ring);
  if (bell) addBellTower(mesh, site, r.ux, r.uy, y + rise, h, detail);
  else addSpire(mesh, site, r.ux, r.uy, y + rise, h, detail);
}
