// Grid-aligned camera (play-feel Requirement 3.3). The fit in camera.ts works at yaw 0; a camera turned by `yawDeg`
// about the vertical axis sees the world exactly as a yaw-0 camera sees the world turned the other way. So the fit
// runs on the points turned by -yaw, and the resulting pose is turned by +yaw (about the vertical axis through the
// origin), which keeps every frame point where the fit put it on screen. Pure: no GL, no DOM.
import { fitCameraToPoints, type CameraPose, type Margins } from "./camera";
import type { CanvasSize } from "../render/layout";
import type { Vec3 } from "./world";

const RAD = Math.PI / 180;

/** The same rotation camera.ts uses for yaw: (x, y, z) about the vertical axis by `yawDeg`. */
export function rotateY(v: Vec3, yawDeg: number): Vec3 {
  const c = Math.cos(yawDeg * RAD);
  const s = Math.sin(yawDeg * RAD);
  return { x: v.x * c + v.z * s, y: v.y, z: -v.x * s + v.z * c };
}

/** `fitCameraToPoints` for a camera turned by `yawDeg`; with yaw 0 it is exactly `fitCameraToPoints`. */
export function fitCameraToPointsYawed(
  points: readonly Vec3[], canvas: CanvasSize, margins: Margins, tiltDeg: number, yawDeg: number,
): CameraPose {
  if (!(Number.isFinite(yawDeg) && yawDeg !== 0)) return fitCameraToPoints(points, canvas, margins, tiltDeg);
  const turned = points.map((p) => rotateY(p, -yawDeg));
  const pose = fitCameraToPoints(turned, canvas, margins, tiltDeg);
  return { ...pose, position: rotateY(pose.position, yawDeg), target: rotateY(pose.target, yawDeg), yawDeg: pose.yawDeg + yawDeg };
}

/** Camera position for an intro tilt (`tiltDeg` from vertical) at `distance` from `target`, turned by `yawDeg`. */
export function orbitPosition(target: Vec3, distance: number, tiltDeg: number, yawDeg: number): Vec3 {
  const a = tiltDeg * RAD;
  const off = rotateY({ x: 0, y: Math.cos(a) * distance, z: Math.sin(a) * distance }, yawDeg);
  return { x: target.x + off.x, y: target.y + off.y, z: target.z + off.z };
}

/**
 * The camera's up vector for a Grid_Yaw: north (-z) turned by `yawDeg`. The renderer sets it before every lookAt;
 * with a fixed north-up vector, lookAt would roll the yawed camera back toward north and undo the turn.
 */
export function cameraUp(yawDeg: number): Vec3 {
  return rotateY({ x: 0, y: 0, z: -1 }, yawDeg);
}

/** The death-beat nudge of `m` metres along the turned screen's right (kiro-review-fixes 3); (m, 0, 0) at yaw 0. */
export function nudgeOffset(m: number, yawDeg: number): Vec3 {
  const r = rotateY({ x: 1, y: 0, z: 0 }, yawDeg);
  return { x: r.x * m, y: 0, z: r.z * m };
}
