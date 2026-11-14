// CPU triangle rasteriser for the render tests (visual-pipeline-characters task 6.4).
// Plain TypeScript: no GL context, no extra package, no Math.random. A raster holds a z-buffer, a colour buffer of
// linear HDR radiance (tone mapping happens later, per pixel) and an id buffer naming what covers each pixel.
//
// Conventions: matrices are column-major (element row r, column c at index c * 4 + r), like three.js. Pixels are
// sampled at their centre, y points down, and a pixel on a triangle edge counts as covered, so two triangles that
// share an edge both touch it (the z-test keeps one). Triangles with a vertex at or behind the eye are skipped.
import type { CameraPose } from "../../game/render3d/camera";

export const ID = {
  SKY: 0, ENV: 1, WOODY: 2, WOLFY: 3, DRAC: 4, MUMMIE: 5, FRANKY: 6, PICKUP: 7, POOL: 8, OUTLINE: 9,
} as const;
export type PixelId = (typeof ID)[keyof typeof ID];

export type Mat4 = ArrayLike<number>;
export type Vec3t = readonly [number, number, number];

export type Raster = {
  width: number;
  height: number;
  /** NDC depth in [-1, 1], Infinity where nothing is drawn. */
  depth: Float64Array;
  /** Linear radiance, 3 floats per pixel. */
  colour: Float32Array;
  id: Uint8Array;
};

export function createRaster(width: number, height: number): Raster {
  const n = width * height;
  return {
    width, height, depth: new Float64Array(n).fill(Infinity), colour: new Float32Array(n * 3), id: new Uint8Array(n),
  };
}

/** a * b for column-major 4x4 matrices. */
export function mulMat4(a: Mat4, b: Mat4): Float64Array {
  const o = new Float64Array(16);
  for (let c = 0; c < 4; c++) {
    for (let r = 0; r < 4; r++) {
      let s = 0;
      for (let k = 0; k < 4; k++) s += a[k * 4 + r]! * b[c * 4 + k]!;
      o[c * 4 + r] = s;
    }
  }
  return o;
}

export type Camera = {
  kind: "perspective" | "orthographic";
  eye: Vec3t;
  /** Forward, right and up unit vectors. */
  f: Vec3t;
  r: Vec3t;
  u: Vec3t;
  near: number;
  far: number;
  tanHalfY: number;
  aspect: number;
  viewProj: Float64Array;
};

const sub = (a: Vec3t, b: Vec3t): Vec3t => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Vec3t, b: Vec3t): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3t, b: Vec3t): Vec3t => [
  a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0],
];
function unit(a: Vec3t): Vec3t {
  const l = Math.hypot(a[0], a[1], a[2]);
  return [a[0] / l, a[1] / l, a[2] / l];
}

/** Look-at basis for the pose with the world up (0, 0, -1), the same up the renderer gives its camera. */
function basis(pose: CameraPose): Pick<Camera, "eye" | "f" | "r" | "u"> {
  const eye: Vec3t = [pose.position.x, pose.position.y, pose.position.z];
  const f = unit(sub([pose.target.x, pose.target.y, pose.target.z], eye));
  const r = unit(cross(f, [0, 0, -1]));
  return { eye, f, r, u: cross(r, f) };
}

function viewMatrix(b: Pick<Camera, "eye" | "f" | "r" | "u">): Float64Array {
  const rows: Vec3t[] = [b.r, b.u, [-b.f[0], -b.f[1], -b.f[2]]];
  const m = new Float64Array(16);
  rows.forEach((row, i) => {
    m[0 * 4 + i] = row[0];
    m[1 * 4 + i] = row[1];
    m[2 * 4 + i] = row[2];
    m[3 * 4 + i] = -dot(row, b.eye);
  });
  m[15] = 1;
  return m;
}

/** Perspective camera from a pose: the pose's vertical field of view, the canvas aspect, three.js depth range. */
export function perspectiveCamera(pose: CameraPose, width: number, height: number, near = 1, far = 2000): Camera {
  const b = basis(pose);
  const tanHalfY = Math.tan((pose.fovDeg * Math.PI) / 360);
  const aspect = width / height;
  const p = new Float64Array(16);
  p[0] = 1 / (tanHalfY * aspect);
  p[5] = 1 / tanHalfY;
  p[10] = (far + near) / (near - far);
  p[11] = -1;
  p[14] = (2 * far * near) / (near - far);
  return { kind: "perspective", ...b, near, far, tanHalfY, aspect, viewProj: mulMat4(p, viewMatrix(b)) };
}

/** Orthographic camera along the pose's view direction; the view volume is 2 * halfWidth by 2 * halfHeight metres. */
export function orthographicCamera(
  pose: CameraPose, halfWidth: number, halfHeight: number, near = 1, far = 2000,
): Camera {
  const b = basis(pose);
  const p = new Float64Array(16);
  p[0] = 1 / halfWidth;
  p[5] = 1 / halfHeight;
  p[10] = -2 / (far - near);
  p[14] = -(far + near) / (far - near);
  p[15] = 1;
  return {
    kind: "orthographic", ...b, near, far, tanHalfY: 0, aspect: halfWidth / halfHeight,
    viewProj: mulMat4(p, viewMatrix(b)),
  };
}

/** World point seen at pixel (sx, sy) with the stored NDC depth. Perspective cameras only. */
export function unproject(cam: Camera, sx: number, sy: number, width: number, height: number, ndcZ: number): Vec3t {
  if (cam.kind !== "perspective") throw new Error("unproject needs a perspective camera");
  const { near: n, far: f } = cam;
  const viewDepth = ((2 * f * n) / (n - f)) / (ndcZ + (f + n) / (n - f));
  const kx = ((sx / width) * 2 - 1) * cam.tanHalfY * cam.aspect;
  const ky = (1 - (sy / height) * 2) * cam.tanHalfY;
  const at = (i: 0 | 1 | 2): number => cam.eye[i] + (cam.f[i] + cam.r[i] * kx + cam.u[i] * ky) * viewDepth;
  return [at(0), at(1), at(2)];
}

/** A camera whose view-projection is the identity: positions are given directly in NDC. For tests. */
export function ndcCamera(): Camera {
  const viewProj = new Float64Array(16);
  for (let i = 0; i < 4; i++) viewProj[i * 5] = 1;
  return {
    kind: "orthographic", eye: [0, 0, 0], f: [0, 0, -1], r: [1, 0, 0], u: [0, 1, 0], near: -1, far: 1,
    tanHalfY: 0, aspect: 1, viewProj,
  };
}

export type DrawOptions = {
  id: PixelId;
  /** Added on top of what is already in the colour buffer; depth is tested but not written. */
  additive?: boolean;
  /** Subtracted from the NDC depth before the test, so a decal wins over the surface it lies on. */
  depthBias?: number;
};

const EPS_W = 1e-6;
let clipBuf = new Float64Array(0);

/**
 * Draws indexed triangles (or sequential triples when `indices` is null). `colours` is 3 linear floats per vertex,
 * or a single triple for a flat colour. `model` is the object-to-world matrix (null for identity).
 * Returns the number of pixels written.
 */
export function drawMesh(
  r: Raster, cam: Camera, model: Mat4 | null, positions: ArrayLike<number>, indices: ArrayLike<number> | null,
  colours: ArrayLike<number>, opts: DrawOptions,
): number {
  const m = model ? mulMat4(cam.viewProj, model) : cam.viewProj;
  const nv = Math.floor(positions.length / 3);
  if (clipBuf.length < nv * 4) clipBuf = new Float64Array(nv * 4);
  for (let v = 0; v < nv; v++) {
    const x = positions[v * 3]!, y = positions[v * 3 + 1]!, z = positions[v * 3 + 2]!;
    for (let k = 0; k < 4; k++) clipBuf[v * 4 + k] = m[k]! * x + m[4 + k]! * y + m[8 + k]! * z + m[12 + k]!;
  }
  const flat = colours.length === 3;
  const count = indices ? indices.length : nv;
  let written = 0;
  for (let t = 0; t + 2 < count; t += 3) {
    const a = indices ? indices[t]! : t, b = indices ? indices[t + 1]! : t + 1, c = indices ? indices[t + 2]! : t + 2;
    written += fillTriangle(r, a, b, c, flat, colours, opts);
  }
  return written;
}

function fillTriangle(
  r: Raster, a: number, b: number, c: number, flat: boolean, col: ArrayLike<number>, opts: DrawOptions,
): number {
  const W = r.width, H = r.height;
  const ids = [a, b, c];
  const sx: number[] = [], sy: number[] = [], sz: number[] = [], iw: number[] = [];
  for (const v of ids) {
    const w = clipBuf[v * 4 + 3]!;
    if (!(w > EPS_W) || !Number.isFinite(w)) return 0;
    sx.push(((clipBuf[v * 4]! / w) * 0.5 + 0.5) * W);
    sy.push((1 - ((clipBuf[v * 4 + 1]! / w) * 0.5 + 0.5)) * H);
    sz.push(clipBuf[v * 4 + 2]! / w);
    iw.push(1 / w);
  }
  const area = (sx[2]! - sx[0]!) * (sy[1]! - sy[0]!) - (sy[2]! - sy[0]!) * (sx[1]! - sx[0]!);
  if (area === 0 || !Number.isFinite(area)) return 0;
  const x0 = Math.max(0, Math.floor(Math.min(sx[0]!, sx[1]!, sx[2]!)));
  const x1 = Math.min(W - 1, Math.ceil(Math.max(sx[0]!, sx[1]!, sx[2]!)));
  const y0 = Math.max(0, Math.floor(Math.min(sy[0]!, sy[1]!, sy[2]!)));
  const y1 = Math.min(H - 1, Math.ceil(Math.max(sy[0]!, sy[1]!, sy[2]!)));
  const bias = opts.depthBias ?? 0;
  let written = 0;
  for (let y = y0; y <= y1; y++) {
    const py = y + 0.5;
    for (let x = x0; x <= x1; x++) {
      const px = x + 0.5;
      const l0 = ((px - sx[1]!) * (sy[2]! - sy[1]!) - (py - sy[1]!) * (sx[2]! - sx[1]!)) / area;
      const l1 = ((px - sx[2]!) * (sy[0]! - sy[2]!) - (py - sy[2]!) * (sx[0]! - sx[2]!)) / area;
      const l2 = ((px - sx[0]!) * (sy[1]! - sy[0]!) - (py - sy[0]!) * (sx[1]! - sx[0]!)) / area;
      if (l0 < 0 || l1 < 0 || l2 < 0) continue;
      const z = l0 * sz[0]! + l1 * sz[1]! + l2 * sz[2]! - bias;
      const p = y * W + x;
      if (z < -1 || z > 1 || !(z < r.depth[p]!)) continue;
      const q0 = l0 * iw[0]!, q1 = l1 * iw[1]!, q2 = l2 * iw[2]!;
      const inv = 1 / (q0 + q1 + q2);
      for (let k = 0; k < 3; k++) {
        const v = flat
          ? col[k]!
          : (q0 * col[a * 3 + k]! + q1 * col[b * 3 + k]! + q2 * col[c * 3 + k]!) * inv;
        r.colour[p * 3 + k] = opts.additive ? r.colour[p * 3 + k]! + v : v;
      }
      if (!opts.additive) r.depth[p] = z;
      r.id[p] = opts.id;
      written++;
    }
  }
  return written;
}
