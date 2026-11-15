/**
 * Roof feature mesh accumulator and solid primitives (visual-gothic-tracking task 5.2).
 * Pure and deterministic. Every triangle owns its three vertices (flat shading) and is wound so its
 * normal points away from a caller-supplied interior `hint` point, so callers never reason about winding.
 * Scene_Space: x east, y up, z = -(Local_Plane y).
 */
import type { Point } from "./ring";

export type Vec3 = readonly [number, number, number];
export type Rgb = readonly [number, number, number];

export type RoofFeatureBuffers = {
  positions: Float32Array;
  normals: Float32Array;
  /** Linear RGB. */
  colors: Float32Array;
  /** Metres divided by 2. */
  uv: Float32Array;
  /** Building index, one float per vertex. */
  bid: Float32Array;
  /** 1 on eave, rim and tip vertices (the silhouette), 0 elsewhere. */
  edge: Float32Array;
  indices: Uint32Array;
};

/** Roof slope and trim brightness relative to the building colour (same band as roof caps). */
export const FACTOR_SLOPE = 1.08;
/** Task 5.5 C1: 1.18 to 1.22, so the roof edge trim separates from the walls (baked vertex colour only).
 * 1.24 rendered 0.1828 at the brightest wall, over the 0.18 roof band maximum. */
export const FACTOR_TRIM = 1.22;
const MIN_DOUBLE_AREA = 1e-7;
const NO_EDGE: readonly [number, number, number] = [0, 0, 0];

/** Slope shade range: a slope facing the key light (south-west) keeps SLOPE_SHADE_LIT, the opposite side SLOPE_SHADE_DARK. */
export const SLOPE_SHADE_LIT = 0.42;
export const SLOPE_SHADE_DARK = 0.25; // 0.2 rendered 0.00999 on the darkest wall, under the 0.01 band floor (bake-apply test)
/** Horizontal direction toward the key light (KEY_DIR x and z, normalised). */
const KEY_AZ: readonly [number, number] = [-0.35 / Math.hypot(0.35, 0.6), 0.6 / Math.hypot(0.35, 0.6)];

/**
 * Baked slope shading (roof-read fix). The hemisphere fill dominates the night light, so a pitched face and a
 * flat cap rendered almost the same from the play camera. Faces tilted off horizontal (0.15 < ny < 0.7, which
 * covers hips, gables and cones but not walls, caps or posts) get a colour factor from their azimuth against the
 * key light, 1 x SLOPE_SHADE_LIT toward it down to SLOPE_SHADE_DARK away from it. Only darkens: the roof band
 * maximum (0.18) cannot be exceeded. Pure.
 */
export function slopeShade(nx: number, ny: number, nz: number): number {
  if (Math.abs(ny) >= 0.7 || ny <= 0.15) return 1;
  const h = Math.hypot(nx, nz);
  if (h < 1e-9) return 1;
  const t = (((nx / h) * KEY_AZ[0] + (nz / h) * KEY_AZ[1]) + 1) / 2;
  return SLOPE_SHADE_DARK + (SLOPE_SHADE_LIT - SLOPE_SHADE_DARK) * t;
}

/** Local_Plane point and height to Scene_Space. */
export function scenePoint(p: Point, y: number): Vec3 {
  return [p[0], y, -p[1]];
}

/** A hint far below a point: makes a triangle face up. */
export function below(a: Vec3): Vec3 {
  return [a[0], a[1] - 1000, a[2]];
}

export type RoofMesh = {
  setTint(rgb: Rgb, bid: number): void;
  /** One triangle, wound to face away from `hint`. `e` are the edge flags of a, b, c. */
  tri(a: Vec3, b: Vec3, c: Vec3, hint: Vec3, factor?: number, e?: readonly [number, number, number]): void;
  quad(a: Vec3, b: Vec3, c: Vec3, d: Vec3, hint: Vec3, factor?: number, e?: number): void;
  triangles(): number;
  build(): RoofFeatureBuffers;
};

export function createRoofMesh(): RoofMesh {
  const pos: number[] = [];
  const nrm: number[] = [];
  const col: number[] = [];
  const uv: number[] = [];
  const bids: number[] = [];
  const edge: number[] = [];
  let tint: Rgb = [1, 1, 1];
  let bid = 0;
  let count = 0;

  const tri: RoofMesh["tri"] = (a, b, c, hint, factor = FACTOR_SLOPE, e = NO_EDGE) => {
    let p1 = b;
    let p2 = c;
    let e1 = e[1];
    let e2 = e[2];
    let nx = (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]);
    let ny = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]);
    let nz = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    const len = Math.hypot(nx, ny, nz);
    if (len < MIN_DOUBLE_AREA) return;
    nx /= len;
    ny /= len;
    nz /= len;
    const mx = (a[0] + b[0] + c[0]) / 3;
    const my = (a[1] + b[1] + c[1]) / 3;
    const mz = (a[2] + b[2] + c[2]) / 3;
    if (nx * (mx - hint[0]) + ny * (my - hint[1]) + nz * (mz - hint[2]) < 0) {
      p1 = c;
      p2 = b;
      e1 = e[2];
      e2 = e[1];
      nx = -nx;
      ny = -ny;
      nz = -nz;
    }
    const shade = slopeShade(nx, ny, nz);
    const r = Math.min(1, tint[0] * factor * shade);
    const g = Math.min(1, tint[1] * factor * shade);
    const bl = Math.min(1, tint[2] * factor * shade);
    const flat = Math.abs(ny) >= 0.7;
    pos.push(a[0], a[1], a[2], p1[0], p1[1], p1[2], p2[0], p2[1], p2[2]);
    nrm.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
    col.push(r, g, bl, r, g, bl, r, g, bl);
    if (flat) uv.push(a[0] / 2, a[2] / 2, p1[0] / 2, p1[2] / 2, p2[0] / 2, p2[2] / 2);
    else uv.push((a[0] + a[2]) / 2, a[1] / 2, (p1[0] + p1[2]) / 2, p1[1] / 2, (p2[0] + p2[2]) / 2, p2[1] / 2);
    bids.push(bid, bid, bid);
    edge.push(e[0], e1, e2);
    count++;
  };

  return {
    setTint(rgb, id) {
      tint = rgb;
      bid = id;
    },
    tri,
    quad(a, b, c, d, hint, factor, e = 0) {
      tri(a, b, c, hint, factor, [e, e, e]);
      tri(a, c, d, hint, factor, [e, e, e]);
    },
    triangles: () => count,
    build() {
      const indices = new Uint32Array(count * 3);
      for (let i = 0; i < indices.length; i++) indices[i] = i;
      return {
        positions: new Float32Array(pos),
        normals: new Float32Array(nrm),
        colors: new Float32Array(col),
        uv: new Float32Array(uv),
        bid: new Float32Array(bids),
        edge: new Float32Array(edge),
        indices,
      };
    },
  };
}

/**
 * A mesh that only counts triangles: same degenerate-triangle rule as `createRoofMesh`, no vertex storage.
 * The trim (roof-trim.ts) measures many candidate roofs this way and draws only the chosen ones.
 */
export function createCountingMesh(): RoofMesh {
  let count = 0;
  const tri: RoofMesh["tri"] = (a, b, c) => {
    const nx = (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]);
    const ny = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]);
    const nz = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    if (Math.hypot(nx, ny, nz) >= MIN_DOUBLE_AREA) count++;
  };
  return {
    setTint() {},
    tri,
    quad(a, b, c, d, hint, factor, e = 0) {
      tri(a, b, c, hint, factor, [e, e, e]);
      tri(a, c, d, hint, factor, [e, e, e]);
    },
    triangles: () => count,
    build() {
      throw new Error("a counting mesh has no buffers");
    },
  };
}

export type SolidOptions = { factor?: number; edgeTop?: boolean; topCap?: boolean; bottomCap?: boolean };

/**
 * Frustum (or cone when `r1` is 0) with `sides` sides around the vertical axis at local (cx, cy).
 * Radii are circumradii. Closed with optional caps. 2 triangles per side, 1 per side for a cone.
 */
export function addFrustum(
  mesh: RoofMesh, cx: number, cy: number, y0: number, y1: number,
  r0: number, r1: number, sides: number, rot: number, o: SolidOptions = {},
): void {
  const f = o.factor ?? FACTOR_SLOPE;
  const hint = scenePoint([cx, cy], (y0 + y1) / 2);
  const ring = (r: number, y: number): Vec3[] =>
    Array.from({ length: sides }, (_, k) => {
      const a = rot + (k / sides) * Math.PI * 2;
      return scenePoint([cx + r * Math.cos(a), cy + r * Math.sin(a)], y);
    });
  const bot = ring(r0, y0);
  const top = ring(r1, y1);
  const apex = scenePoint([cx, cy], y1);
  const topEdge = o.edgeTop ? 1 : 0;
  for (let k = 0; k < sides; k++) {
    const k1 = (k + 1) % sides;
    if (r1 < 1e-6) mesh.tri(bot[k] as Vec3, bot[k1] as Vec3, apex, hint, f, [0, 0, 1]);
    else mesh.quad(bot[k] as Vec3, bot[k1] as Vec3, top[k1] as Vec3, top[k] as Vec3, hint, f, topEdge);
    if (o.bottomCap) mesh.tri(scenePoint([cx, cy], y0), bot[k] as Vec3, bot[k1] as Vec3, hint, f);
    if (o.topCap && r1 >= 1e-6) mesh.tri(apex, top[k] as Vec3, top[k1] as Vec3, hint, f, [0, topEdge, topEdge]);
  }
}

/**
 * Box centred at local (cx, cy) with half extents `hu` along the unit axis (ux, uy) and `hw` along its
 * perpendicular. Four sides always (8 triangles); top and bottom optional (2 each).
 */
export function addBox(
  mesh: RoofMesh, cx: number, cy: number, ux: number, uy: number, hu: number, hw: number,
  y0: number, y1: number, o: SolidOptions = {},
): void {
  const f = o.factor ?? FACTOR_SLOPE;
  const wx = -uy;
  const wy = ux;
  const c = (su: number, sw: number): Point => [cx + ux * hu * su + wx * hw * sw, cy + uy * hu * su + wy * hw * sw];
  const corners = [c(-1, -1), c(1, -1), c(1, 1), c(-1, 1)];
  const hint = scenePoint([cx, cy], (y0 + y1) / 2);
  const topEdge = o.topCap ? 1 : 0;
  for (let k = 0; k < 4; k++) {
    const p = corners[k] as Point;
    const q = corners[(k + 1) % 4] as Point;
    mesh.quad(scenePoint(p, y0), scenePoint(q, y0), scenePoint(q, y1), scenePoint(p, y1), hint, f);
  }
  if (o.topCap) {
    const t = corners.map((p) => scenePoint(p, y1));
    mesh.quad(t[0] as Vec3, t[1] as Vec3, t[2] as Vec3, t[3] as Vec3, hint, f, topEdge);
  }
  if (o.bottomCap) {
    const t = corners.map((p) => scenePoint(p, y0));
    mesh.quad(t[0] as Vec3, t[1] as Vec3, t[2] as Vec3, t[3] as Vec3, hint, f);
  }
}
