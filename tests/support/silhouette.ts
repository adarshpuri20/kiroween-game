// Silhouette_Mask support for the silhouette distinctness test (visual-pipeline-characters task 6.6).
// One Actor alone in its active Form, body and outline hull only (no glow parts), drawn by the CPU rasteriser
// from an orthographic camera that looks along the play camera direction (TILT_DEG from vertical), at 4 px per
// metre in a 160 x 160 buffer. No GL context, no Math.random.
import type { BufferGeometry } from "three";
import { TILT_DEG, type CameraPose } from "../../game/render3d/camera";
import { buildForm } from "../../game/render3d/characters/build-geometry";
import type { CharSet } from "../../game/render3d/characters/parts";
import { createRaster, drawMesh, orthographicCamera, ID } from "./cpu-raster";

export const MASK_SIZE = 160;
export const PX_PER_M = 4;
const CAMERA_DISTANCE = 100;

export type Mask = { readonly width: number; readonly height: number; readonly data: Uint8Array };
/** Heading directions in the Local_Plane (x east, y north), in the order the test reports them. */
export const FACINGS = {
  east: { x: 1, y: 0 },
  west: { x: -1, y: 0 },
  north: { x: 0, y: 1 },
  south: { x: 0, y: -1 },
} as const;
export type FacingName = keyof typeof FACINGS;

export function emptyMask(width = MASK_SIZE, height = MASK_SIZE): Mask {
  return { width, height, data: new Uint8Array(width * height) };
}

/** A filled axis-aligned rectangle [x0, x1) x [y0, y1), for tests. */
export function rectMask(x0: number, y0: number, x1: number, y1: number, size = MASK_SIZE): Mask {
  const m = emptyMask(size, size);
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) m.data[y * size + x] = 1;
  return m;
}

export function maskArea(m: Mask): number {
  let n = 0;
  for (let i = 0; i < m.data.length; i++) n += m.data[i]!;
  return n;
}

/** Centroid in pixel units, or the buffer centre for an empty mask. */
export function maskCentroid(m: Mask): { x: number; y: number } {
  let n = 0, sx = 0, sy = 0;
  for (let y = 0; y < m.height; y++) {
    for (let x = 0; x < m.width; x++) {
      if (m.data[y * m.width + x]) { n++; sx += x + 0.5; sy += y + 0.5; }
    }
  }
  return n === 0 ? { x: m.width / 2, y: m.height / 2 } : { x: sx / n, y: sy / n };
}

/**
 * Intersection over union after moving both centroids to the buffer centre (whole-pixel shifts).
 * Two empty masks count as identical (1); one empty mask against a filled one gives 0.
 */
export function maskIoU(a: Mask, b: Mask): number {
  const ca = maskCentroid(a), cb = maskCentroid(b);
  const ax = Math.round(a.width / 2 - ca.x), ay = Math.round(a.height / 2 - ca.y);
  const bx = Math.round(b.width / 2 - cb.x), by = Math.round(b.height / 2 - cb.y);
  const w = Math.max(a.width, b.width), h = Math.max(a.height, b.height);
  const at = (m: Mask, dx: number, dy: number, x: number, y: number): number => {
    const sx = x - dx, sy = y - dy;
    return sx < 0 || sy < 0 || sx >= m.width || sy >= m.height ? 0 : m.data[sy * m.width + sx]!;
  };
  let inter = 0, union = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = at(a, ax, ay, x, y), q = at(b, bx, by, x, y);
      inter += p & q;
      union += p | q;
    }
  }
  return union === 0 ? 1 : inter / union;
}

/** Mirrors a mask left to right. */
export function reflectMask(m: Mask): Mask {
  const out = emptyMask(m.width, m.height);
  for (let y = 0; y < m.height; y++) {
    for (let x = 0; x < m.width; x++) out.data[y * m.width + x] = m.data[y * m.width + (m.width - 1 - x)]!;
  }
  return out;
}

/**
 * Front-half against reflected back-half. `forward` is the screen direction of the heading: "+x", "-x", "+y" or
 * "-y" (y down). The split is at the whole-pixel centroid along that axis; the back half is mirrored across it.
 * No re-centring, so a front cue that is missing from the back shows as a difference.
 */
export function frontBackIoU(m: Mask, forward: "+x" | "-x" | "+y" | "-y"): number {
  const c = maskCentroid(m);
  const horizontal = forward === "+x" || forward === "-x";
  const sign = forward[0] === "+" ? 1 : -1;
  const split = Math.round(horizontal ? c.x : c.y);
  const front = new Set<number>(), back = new Set<number>();
  for (let y = 0; y < m.height; y++) {
    for (let x = 0; x < m.width; x++) {
      if (!m.data[y * m.width + x]) continue;
      const d = (horizontal ? x : y) - split;
      // keyed by the distance from the split line and by the cross coordinate
      const key = Math.abs(d) * 1000 + (horizontal ? y : x);
      if (d * sign > 0) front.add(key);
      else if (d * sign < 0) back.add(key);
    }
  }
  let inter = 0;
  for (const k of front) if (back.has(k)) inter++;
  const union = front.size + back.size - inter;
  return union === 0 ? 1 : inter / union;
}

/** Screen direction of each facing under the play camera (east is screen right, north is screen up). */
export const FORWARD_ON_SCREEN: Readonly<Record<FacingName, "+x" | "-x" | "+y" | "-y">> = {
  east: "+x", west: "-x", north: "-y", south: "+y",
};

function orthoPose(tiltDeg: number, centreY: number): CameraPose {
  const t = (tiltDeg * Math.PI) / 180;
  const target = { x: 0, y: centreY, z: 0 };
  return {
    position: {
      x: 0, y: centreY + Math.cos(t) * CAMERA_DISTANCE, z: Math.sin(t) * CAMERA_DISTANCE,
    },
    target, tiltDeg, fovDeg: 40, yawDeg: 0,
  };
}

/** Positions of `g` turned by `yaw` about the vertical axis (Scene_Space, like `rotation.y` in three.js). */
function yawed(g: BufferGeometry, yaw: number): Float32Array {
  const p = g.getAttribute("position");
  const out = new Float32Array(p.count * 3);
  const c = Math.cos(yaw), s = Math.sin(yaw);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    out[i * 3] = x * c + z * s;
    out[i * 3 + 1] = p.getY(i);
    out[i * 3 + 2] = -x * s + z * c;
  }
  return out;
}

/**
 * Silhouette_Mask of the active Form of `set`, turned to `facing` (a yaw from `nextFacing`) after the Form's own
 * `frontYaw`, drawn along the camera direction `tiltDeg` from vertical (0 is straight down).
 */
export function silhouetteMask(set: CharSet, facing: number, frontYaw: number, tiltDeg = TILT_DEG): Mask {
  const form = buildForm(set.active, set.heightM.active);
  const raster = createRaster(MASK_SIZE, MASK_SIZE);
  const half = MASK_SIZE / PX_PER_M / 2;
  const cam = orthographicCamera(orthoPose(tiltDeg, set.heightM.active / 2), half, half);
  const yaw = facing + frontYaw;
  for (const g of [form.body, form.hull]) {
    if (!g) continue;
    const index = g.getIndex();
    drawMesh(raster, cam, null, yawed(g, yaw), index ? index.array : null, [1, 1, 1], { id: ID.WOLFY });
  }
  form.body?.dispose();
  form.glow?.dispose();
  form.hull?.dispose();
  const mask = emptyMask();
  for (let i = 0; i < mask.data.length; i++) mask.data[i] = raster.id[i] === 0 ? 0 : 1;
  return mask;
}

/** The pure top-down mask, for the report only. It has no threshold. */
export function topDownMask(set: CharSet, facing: number, frontYaw: number): Mask {
  return silhouetteMask(set, facing, frontYaw, 0);
}

/** Largest forward-axis coordinate of any frontCue part against the mean part position (both along +front). */
export function frontCueMargin(set: CharSet, axis: 0 | 2): number {
  const parts = set.active;
  // Form centre: middle of the parts' extent along the axis (rotation of single parts is ignored).
  const lo = Math.min(...parts.map((p) => p.pos[axis] - p.size[axis] / 2));
  const hi = Math.max(...parts.map((p) => p.pos[axis] + p.size[axis] / 2));
  const centre = (lo + hi) / 2;
  const cues = parts.filter((p) => p.frontCue).map((p) => p.pos[axis] - centre);
  return cues.length === 0 ? -Infinity : Math.max(...cues);
}
