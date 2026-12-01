// Pure camera pose, fit, projection and idle drift. No Three.js, no I/O.
// Scene_Space: x east, y up, z south. The camera sits south of its target and looks north and down.
import { COMPACT_HUD, COMPACT_HUD_MAX_WIDTH, type CanvasSize, type Extent } from "../render/layout";
import type { Vec3 } from "./world";

export const TILT_DEG = 35;
export const FOV_DEG = 40;
export const MIN_DISTANCE = 50;
/**
 * Box height (m) of the extent-only helpers `fitCamera` and `fitFill`. They are not used by the renderer
 * (it fits `fitCameraToPoints` to the slab frame points, whose roofs sit at MAX_HEIGHT); the frozen anchor
 * and actor-size tests use them as a fixed pose generator.
 */
export const EXTENT_FIT_HEIGHT_M = 9;
/** HUD band plus 16 px on top, 16 px sides, 32 px bottom for the HTML attribution label. */
export const RENDER3D_MARGIN = { side: 16, top: 84, bottom: 32 } as const;
/** Largest idle-drift yaw (degrees) and distance growth the fit allows for. */
export const DRIFT_YAW_DEG = 2;
export const DRIFT_SCALE = 0.01;

/** The renderer's original fixed far plane (m); the fitted far plane never goes below it. */
export const MIN_FAR_M = 2000;
/** The far plane reaches this factor past the farthest frame point; the near plane sits at NEAR_SHARE of the gap to the nearest one. */
export const FAR_MARGIN = 1.3;
export const NEAR_SHARE = 0.3;

/** Largest 3D distance (m) from `target` to any of `points`; 0 for no points. Pure. */
export function frameRadius(points: readonly Vec3[], target: Vec3): number {
  let r = 0;
  for (const p of points) r = Math.max(r, Math.hypot(p.x - target.x, p.y - target.y, p.z - target.z));
  return r;
}

/**
 * Near and far clip planes for a camera `distance` metres from its target when every frame point lies within
 * `radius` metres of that target. A fixed 2,000 m far plane cut the whole map off on phones and portrait
 * screens (the fit puts the camera 2.3 km away there) and on neighbourhoods over about 1 km. Fitting both
 * planes keeps the scene inside the frustum at any canvas size and keeps depth precision. Pure.
 */
export function clipPlanes(distance: number, radius: number): { near: number; far: number } {
  const near = Math.max(1, (distance - radius) * NEAR_SHARE);
  const far = Math.max(MIN_FAR_M, (distance + radius) * FAR_MARGIN, near + 1);
  return { near, far };
}

export type CameraPose = {
  position: Vec3;
  target: Vec3;
  tiltDeg: number;
  fovDeg: number;
  /** Rotation about the vertical axis, degrees. 0 unless idle drift is applied. */
  yawDeg: number;
};
export type Margins = { side: number; top: number; bottom: number };
export type PixelPoint = { x: number; y: number };

const RAD = Math.PI / 180;

/** Drawing-buffer ratio: the device pixel ratio capped at 2. Invalid input gives 1. */
export function bufferRatio(dpr: number): number {
  return Number.isFinite(dpr) && dpr > 0 ? Math.min(dpr, 2) : 1;
}

type Basis = { f: Vec3; u: Vec3; r: Vec3 };

function basisOf(tiltDeg: number, yawDeg: number): Basis {
  const t = tiltDeg * RAD;
  const y = yawDeg * RAD;
  const cy = Math.cos(y);
  const sy = Math.sin(y);
  const rot = (v: Vec3): Vec3 => ({ x: v.x * cy + v.z * sy, y: v.y, z: -v.x * sy + v.z * cy });
  return {
    f: rot({ x: 0, y: -Math.cos(t), z: -Math.sin(t) }),
    u: rot({ x: 0, y: Math.sin(t), z: -Math.cos(t) }),
    r: rot({ x: 1, y: 0, z: 0 }),
  };
}

function poseAt(target: Vec3, distance: number, tiltDeg: number, yawDeg: number, fovDeg: number): CameraPose {
  const { f } = basisOf(tiltDeg, yawDeg);
  return {
    position: { x: target.x - f.x * distance, y: target.y - f.y * distance, z: target.z - f.z * distance },
    target,
    tiltDeg,
    fovDeg,
    yawDeg,
  };
}

const dot = (a: Vec3, b: Vec3): number => a.x * b.x + a.y * b.y + a.z * b.z;

/** Perspective projection to canvas CSS pixels (y down). Null when the point is behind the camera. */
export function projectToCanvas(pose: CameraPose, canvas: CanvasSize, p: Vec3): PixelPoint | null {
  const { f, u, r } = basisOf(pose.tiltDeg, pose.yawDeg);
  const rel = { x: p.x - pose.position.x, y: p.y - pose.position.y, z: p.z - pose.position.z };
  const depth = dot(rel, f);
  if (!(depth > 1e-6)) return null;
  const tanHalf = Math.tan((pose.fovDeg * RAD) / 2);
  const aspect = canvas.width / Math.max(canvas.height, 1e-9);
  const nx = dot(rel, r) / (depth * tanHalf * aspect);
  const ny = dot(rel, u) / (depth * tanHalf);
  const x = ((nx + 1) / 2) * canvas.width;
  const y = ((1 - ny) / 2) * canvas.height;
  return Number.isFinite(x) && Number.isFinite(y) ? { x, y } : null;
}

type Rect = { left: number; top: number; right: number; bottom: number };

/** Margins clamped so the usable rectangle is at least 1 px in each direction. */
function usableRect(canvas: CanvasSize, m: Margins): Rect {
  const w = Math.max(canvas.width, 1);
  const h = Math.max(canvas.height, 1);
  const side = Math.min(Math.max(m.side, 0), (w - 1) / 2);
  let top = Math.max(m.top, 0);
  let bottom = Math.max(m.bottom, 0);
  const vertical = top + bottom;
  const maxVertical = h - 1;
  if (vertical > maxVertical) {
    const k = maxVertical / vertical;
    top *= k;
    bottom *= k;
  }
  return { left: side, top, right: w - side, bottom: h - bottom };
}

function corners(extent: Extent): Vec3[] {
  const out: Vec3[] = [];
  for (const x of [extent.minX, extent.maxX]) {
    for (const y of [extent.minY, extent.maxY]) {
      for (const h of [0, EXTENT_FIT_HEIGHT_M]) out.push({ x, y: h, z: -y });
    }
  }
  return out;
}

function projectAll(pose: CameraPose, canvas: CanvasSize, pts: readonly Vec3[]): PixelPoint[] | null {
  const out: PixelPoint[] = [];
  for (const p of pts) {
    const q = projectToCanvas(pose, canvas, p);
    if (!q) return null;
    out.push(q);
  }
  return out;
}

function insideRect(px: readonly PixelPoint[], rect: Rect, slack: number): boolean {
  for (const p of px) {
    if (p.x < rect.left + slack || p.x > rect.right - slack) return false;
    if (p.y < rect.top + slack || p.y > rect.bottom - slack) return false;
  }
  return true;
}

const YAW_SAMPLES = [-1, -0.5, 0, 0.5, 1] as const;

/** Pose at `distance` with its target re-centred so the projected box sits in the middle of the rectangle. */
function centredPose(
  center: Vec3, distance: number, tiltDeg: number, fovDeg: number, canvas: CanvasSize, rect: Rect, pts: readonly Vec3[],
): CameraPose {
  const { u, r } = basisOf(tiltDeg, 0);
  const focal = Math.max(canvas.height, 1e-9) / 2 / Math.tan((fovDeg * RAD) / 2);
  const k = distance / focal;
  let target = center;
  let pose = poseAt(target, distance, tiltDeg, 0, fovDeg);
  for (let i = 0; i < 8; i++) {
    const px = projectAll(pose, canvas, pts);
    if (!px) break;
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const p of px) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    }
    const ex = (rect.left + rect.right) / 2 - (minX + maxX) / 2;
    const ey = (rect.top + rect.bottom) / 2 - (minY + maxY) / 2;
    target = {
      x: target.x - r.x * ex * k + u.x * ey * k,
      y: target.y - r.y * ex * k + u.y * ey * k,
      z: target.z - r.z * ex * k + u.z * ey * k,
    };
    pose = poseAt(target, distance, tiltDeg, 0, fovDeg);
  }
  return pose;
}

/** True when the pose, and every idle-drift variant of it, keeps all points inside the rectangle. */
function fitsWithDrift(pose: CameraPose, canvas: CanvasSize, rect: Rect, slack: number, pts: readonly Vec3[]): boolean {
  for (const variant of driftVariants(pose)) {
    const px = projectAll(variant, canvas, pts);
    if (!px || !insideRect(px, rect, slack)) return false;
  }
  return true;
}

/**
 * The ten idle-drift variants of a pose: yaw samples within ±DRIFT_YAW_DEG at scale 1 and 1 + DRIFT_SCALE.
 * The fit and the occlusion caps share this one definition of the drift range.
 */
export function driftVariants(pose: CameraPose): CameraPose[] {
  const out: CameraPose[] = [];
  for (const scale of [1, 1 + DRIFT_SCALE]) {
    for (const s of YAW_SAMPLES) out.push(driftPose(pose, s * DRIFT_YAW_DEG, scale));
  }
  return out;
}

function driftPose(pose: CameraPose, yawDeg: number, scale: number): CameraPose {
  const y = yawDeg * RAD;
  const cy = Math.cos(y);
  const sy = Math.sin(y);
  const ox = pose.position.x - pose.target.x;
  const oy = pose.position.y - pose.target.y;
  const oz = pose.position.z - pose.target.z;
  return {
    ...pose,
    yawDeg: pose.yawDeg + yawDeg,
    position: {
      x: pose.target.x + (ox * cy + oz * sy) * scale,
      y: pose.target.y + oy * scale,
      z: pose.target.z + (-ox * sy + oz * cy) * scale,
    },
  };
}

/**
 * Fit for the extent's box (ground to EXTENT_FIT_HEIGHT_M): a wrapper over `fitCameraToPoints`.
 * `extent` must already include the street ribbons and sidewalks.
 */
export function fitCamera(extent: Extent, canvas: CanvasSize, margins: Margins, tiltDeg: number): CameraPose {
  const ext: Extent = {
    minX: Number.isFinite(extent.minX) ? extent.minX : 0,
    minY: Number.isFinite(extent.minY) ? extent.minY : 0,
    maxX: Number.isFinite(extent.maxX) ? extent.maxX : 0,
    maxY: Number.isFinite(extent.maxY) ? extent.maxY : 0,
  };
  return fitCameraToPoints(corners(ext), canvas, margins, tiltDeg);
}

/** Margins for the slab fit: the side and bottom margins keep the slab out of the 2% Outer_Ring band. */
export function slabFitMargins(canvas: CanvasSize): Margins {
  return {
    side: Math.max(16, Math.ceil(0.02 * canvas.width) + 2),
    // The compact HUD (narrow windows) is four rows deep; keep the map below it.
    top: canvas.width < COMPACT_HUD_MAX_WIDTH ? COMPACT_HUD.TIMERS_Y + 42 : 84,
    bottom: Math.max(32, Math.ceil(0.02 * canvas.height) + 2),
  };
}

/**
 * Smallest camera distance (doubling then bisection, deterministic) at which every point stays inside the
 * margin rectangle, including idle-drift variants. The target is re-centred on the projected points.
 * Non-finite points are ignored; with no usable point the fit is for the origin.
 */
export function fitCameraToPoints(points: readonly Vec3[], canvas: CanvasSize, margins: Margins, tiltDeg: number): CameraPose {
  const rect = usableRect(canvas, margins);
  const slack = Math.min(0.5, (rect.right - rect.left) / 4, (rect.bottom - rect.top) / 4);
  const finite = points.filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z));
  const pts: readonly Vec3[] = finite.length > 0 ? finite : [{ x: 0, y: 0, z: 0 }];
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const p of pts) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.z < minZ) minZ = p.z;
    if (p.z > maxZ) maxZ = p.z;
  }
  const center: Vec3 = { x: (minX + maxX) / 2, y: 0, z: (minZ + maxZ) / 2 };
  const build = (d: number): CameraPose => centredPose(center, d, tiltDeg, FOV_DEG, canvas, rect, pts);
  const fits = (d: number): CameraPose | null => {
    const pose = build(d);
    return fitsWithDrift(pose, canvas, rect, slack, pts) ? pose : null;
  };

  let hi = MIN_DISTANCE;
  let hiPose = fits(hi);
  for (let i = 0; !hiPose && i < 60; i++) {
    hi *= 2;
    hiPose = fits(hi);
  }
  if (!hiPose) return build(hi);
  if (hi === MIN_DISTANCE) return hiPose;
  let lo = hi / 2;
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    const p = fits(mid);
    if (p) {
      hi = mid;
      hiPose = p;
    } else {
      lo = mid;
    }
  }
  return hiPose;
}

/**
 * Share of the limiting canvas dimension covered by the projected box (ground and roof line).
 * Returns 0 when a corner is behind the camera.
 */
export function fitFill(pose: CameraPose, canvas: CanvasSize, extent: Extent): number {
  const px = projectAll(pose, canvas, corners(extent));
  if (!px) return 0;
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of px) {
    minX = Math.min(minX, p.x);
    maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y);
    maxY = Math.max(maxY, p.y);
  }
  const fill = Math.max((maxX - minX) / Math.max(canvas.width, 1e-9), (maxY - minY) / Math.max(canvas.height, 1e-9));
  return Number.isFinite(fill) ? fill : 0;
}

/** Gentle idle drift for the start screen. A function of `tick` only; unchanged when Reduce_Motion is on. */
export function idleDrift(pose: CameraPose, tick: number, reduceMotion: boolean): CameraPose {
  if (reduceMotion) return pose;
  const yaw = DRIFT_YAW_DEG * Math.sin((tick * 2 * Math.PI) / 600);
  const scale = 1 + (DRIFT_SCALE / 2) * (1 + Math.sin((tick * 2 * Math.PI) / 900 + 1));
  return driftPose(pose, yaw, scale);
}
