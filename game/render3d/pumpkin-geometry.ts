// Pumpkin power-up geometry (spec visual-pipeline-characters, task 4.2). Pure builders, no GL context needed.
//
// Two geometries, so the pumpkin costs two draw calls:
//  - body: ribbed, squashed sphere merged with a curved stem (vertex colours: orange body, green stem);
//  - face: carved eyes, nose and jagged mouth, lifted 0.05 m in front of the body surface on +z.
// The body diameter is 4.8 m (= POWERUP_WIDTH_M, so pickupScale maths is unchanged). Deterministic, no randomness.
import { BufferAttribute, BufferGeometry, CatmullRomCurve3, Color, ShapeUtils, SphereGeometry, TubeGeometry, Vector2, Vector3 } from "three";
import { mergeGeometries } from "./mesh-parts";
import { POWERUP_WIDTH_M } from "./readability";

export const PUMPKIN_RADIUS_M = POWERUP_WIDTH_M / 2; // 2.4
export const PUMPKIN_WIDTH_SEGMENTS = 32;
export const PUMPKIN_HEIGHT_SEGMENTS = 16;
export const PUMPKIN_SQUASH_Y = 0.82;
export const PUMPKIN_RIB_COUNT = 8;
export const PUMPKIN_RIB_DEPTH = 0.07;
export const PUMPKIN_FACE_OFFSET_M = 0.05;
export const PUMPKIN_BODY_COLOUR = "#ff9a3c";
export const PUMPKIN_STEM_COLOUR = "#6b8a2a";
export const PUMPKIN_FACE_COLOUR = "#ffd24a";

const FACE_MAX_EDGE_M = 0.25;

/** Radial scale at azimuth `theta`: 1 + 0.07 cos(8 theta), divided by its maximum so the diameter stays 4.8 m. */
export function ribScale(theta: number): number {
  return (1 + PUMPKIN_RIB_DEPTH * Math.cos(PUMPKIN_RIB_COUNT * theta)) / (1 + PUMPKIN_RIB_DEPTH);
}

function paint(g: BufferGeometry, hex: string): BufferAttribute {
  const c = new Color(hex);
  const n = g.getAttribute("position").count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) arr.set([c.r, c.g, c.b], i * 3);
  return new BufferAttribute(arr, 3);
}

function ribbedSphere(): BufferGeometry {
  const g = new SphereGeometry(PUMPKIN_RADIUS_M, PUMPKIN_WIDTH_SEGMENTS, PUMPKIN_HEIGHT_SEGMENTS);
  const p = g.getAttribute("position");
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const z = p.getZ(i);
    const s = ribScale(Math.atan2(z, x));
    p.setXYZ(i, x * s, p.getY(i) * PUMPKIN_SQUASH_Y, z * s);
  }
  g.computeVertexNormals();
  // Make the texture seam smooth: the first and last vertex of each ring share one normal.
  const n = g.getAttribute("normal");
  const row = PUMPKIN_WIDTH_SEGMENTS + 1;
  const v = new Vector3();
  for (let j = 0; j <= PUMPKIN_HEIGHT_SEGMENTS; j++) {
    const a = j * row;
    const b = a + PUMPKIN_WIDTH_SEGMENTS;
    v.set(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize();
    n.setXYZ(a, v.x, v.y, v.z);
    n.setXYZ(b, v.x, v.y, v.z);
  }
  return g;
}

function stem(): BufferGeometry {
  const curve = new CatmullRomCurve3([
    new Vector3(0, 1.8, 0),
    new Vector3(0.05, 2.25, 0),
    new Vector3(0.25, 2.65, 0),
    new Vector3(0.55, 2.85, 0),
  ]);
  return new TubeGeometry(curve, 6, 0.22, 8, false);
}

/** Ribbed body plus curved stem as one geometry with `position`, `normal`, `color` and an index. */
export function buildPumpkinBodyGeometry(): BufferGeometry {
  const body = ribbedSphere();
  const st = stem();
  const bodyColour = paint(body, PUMPKIN_BODY_COLOUR);
  const stemColour = paint(st, PUMPKIN_STEM_COLOUR);
  const merged = mergeGeometries([body, st]);
  const arr = new Float32Array(bodyColour.array.length + stemColour.array.length);
  arr.set(bodyColour.array as Float32Array, 0);
  arr.set(stemColour.array as Float32Array, bodyColour.array.length);
  merged.setAttribute("color", new BufferAttribute(arr, 3));
  return merged;
}

/** Whether (x, y, z) is inside the body. */
function inside(x: number, y: number, z: number): boolean {
  const yn = y / PUMPKIN_SQUASH_Y;
  const rho2 = PUMPKIN_RADIUS_M * PUMPKIN_RADIUS_M - yn * yn;
  if (rho2 <= 0) return false;
  const r = Math.sqrt(rho2) * ribScale(Math.atan2(z, x));
  return x * x + z * z <= r * r;
}

/** Front (+z) surface of the body at (x, y), found by bisection. */
export function pumpkinSurfaceZ(x: number, y: number): number {
  let lo = 0;
  let hi = PUMPKIN_RADIUS_M + 0.5;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (inside(x, y, mid)) lo = mid;
    else hi = mid;
  }
  return lo;
}

type Tri = [number, number, number, number, number, number];

function subdivide(t: Tri, out: Tri[]): void {
  const [ax, ay, bx, by, cx, cy] = t;
  const longest = Math.max(Math.hypot(bx - ax, by - ay), Math.hypot(cx - bx, cy - by), Math.hypot(ax - cx, ay - cy));
  if (longest <= FACE_MAX_EDGE_M) {
    out.push(t);
    return;
  }
  const abx = (ax + bx) / 2;
  const aby = (ay + by) / 2;
  const bcx = (bx + cx) / 2;
  const bcy = (by + cy) / 2;
  const cax = (cx + ax) / 2;
  const cay = (cy + ay) / 2;
  subdivide([ax, ay, abx, aby, cax, cay], out);
  subdivide([abx, aby, bx, by, bcx, bcy], out);
  subdivide([cax, cay, bcx, bcy, cx, cy], out);
  subdivide([abx, aby, bcx, bcy, cax, cay], out);
}

/** Carved features as counter-clockwise outlines in the x/y plane (metres, body centre at the origin). */
const FACE_OUTLINES: readonly (readonly [number, number])[][] = [
  [[-1.15, 0.5], [-0.5, 0.5], [-0.85, 1.2]], // left eye
  [[0.5, 0.5], [1.15, 0.5], [0.85, 1.2]], // right eye
  [[-0.2, 0.15], [0.2, 0.15], [0, -0.25]], // nose
  [
    [-1.2, -0.8], [-0.6, -0.95], [0, -0.8], [0.6, -0.95], [1.2, -0.8], // bottom edge
    [1.2, -0.3], [0.8, -0.6], [0.4, -0.3], [0, -0.6], [-0.4, -0.3], [-0.8, -0.6], [-1.2, -0.3], // jagged top edge
  ],
];

function outlineTriangles(outline: readonly (readonly [number, number])[], out: Tri[]): void {
  const pts = outline.map(([x, y]) => new Vector2(x, y));
  for (const [i, j, k] of ShapeUtils.triangulateShape(pts, [])) {
    const a = pts[i!]!;
    const b = pts[j!]!;
    const c = pts[k!]!;
    const area = (b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y);
    // Wind counter-clockwise seen from +z.
    subdivide(area >= 0 ? [a.x, a.y, b.x, b.y, c.x, c.y] : [a.x, a.y, c.x, c.y, b.x, b.y], out);
  }
}

/** Eyes, nose and jagged mouth, each point 0.05 m in front of the body surface. One geometry, one colour. */
export function buildPumpkinFaceGeometry(): BufferGeometry {
  const tris: Tri[] = [];
  for (const o of FACE_OUTLINES) outlineTriangles(o, tris);
  const pos = new Float32Array(tris.length * 9);
  const nor = new Float32Array(tris.length * 9);
  const ind = new Uint32Array(tris.length * 3);
  const e = 0.01;
  tris.forEach((t, ti) => {
    for (let k = 0; k < 3; k++) {
      const x = t[k * 2]!;
      const y = t[k * 2 + 1]!;
      const dzdx = (pumpkinSurfaceZ(x + e, y) - pumpkinSurfaceZ(x - e, y)) / (2 * e);
      const dzdy = (pumpkinSurfaceZ(x, y + e) - pumpkinSurfaceZ(x, y - e)) / (2 * e);
      const len = Math.hypot(dzdx, dzdy, 1);
      const v = ti * 3 + k;
      pos.set([x, y, pumpkinSurfaceZ(x, y) + PUMPKIN_FACE_OFFSET_M], v * 3);
      nor.set([-dzdx / len, -dzdy / len, 1 / len], v * 3);
      ind[v] = v;
    }
  });
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(pos, 3));
  g.setAttribute("normal", new BufferAttribute(nor, 3));
  g.setIndex(new BufferAttribute(ind, 1));
  g.setAttribute("color", paint(g, PUMPKIN_FACE_COLOUR));
  return g;
}
