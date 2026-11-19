// Dev-only Gait_Viewer (task 15.8.1, Requirement 38.30): the close camera. Pure maths on top of camera.ts.
import type { CanvasSize } from "../../render/layout";
import { FOV_DEG, projectToCanvas, type CameraPose } from "../camera";
import { gaitProfile, REF_FACTOR, type GaitActor } from "../characters/gait/gait-profile";
import type { Vec3 } from "../world";

/** Actor size factor in the viewer: the one the Gait_Profile table is quoted at, so the cadence is the reference one. */
export const VIEWER_FACTOR = REF_FACTOR;
/** Wanted screen height of the actor in CSS px (Requirement 38.30: about 300 to 500). */
export const TARGET_PX = 400;
/** Tilt from vertical: a raised three-quarter view so the legs read; the side camera is nearly level. */
export const VIEW_TILT_DEG = 50;
export const SIDE_TILT_DEG = 80;

const RAD = Math.PI / 180;

/** Height in metres of the active Form at the viewer factor. */
export function actorHeightM(actor: GaitActor): number {
  return gaitProfile(actor, "active").heightM * VIEWER_FACTOR;
}

/** Projected height in px of a vertical segment of `heightM` standing on the ground at `at`. */
export function projectedHeightPx(pose: CameraPose, canvas: CanvasSize, at: Vec3, heightM: number): number {
  const foot = projectToCanvas(pose, canvas, { x: at.x, y: 0, z: at.z });
  const head = projectToCanvas(pose, canvas, { x: at.x, y: heightM, z: at.z });
  return foot && head ? Math.abs(foot.y - head.y) : 0;
}

function poseFor(target: Vec3, distance: number, tiltDeg: number): CameraPose {
  const t = tiltDeg * RAD;
  return {
    position: { x: target.x, y: target.y + Math.cos(t) * distance, z: target.z + Math.sin(t) * distance },
    target, tiltDeg, fovDeg: FOV_DEG, yawDeg: 0,
  };
}

/**
 * Camera that keeps the actor standing at `at` (ground position, Scene_Space) `targetPx` tall and centred on its
 * mid-height. The distance comes from bisection on the real projection, so it is exact for any canvas size.
 */
export function framePose(
  canvas: CanvasSize, actor: GaitActor, side: boolean, at: Vec3, targetPx = TARGET_PX,
): CameraPose {
  const h = actorHeightM(actor);
  const tilt = side ? SIDE_TILT_DEG : VIEW_TILT_DEG;
  const target = { x: at.x, y: h / 2, z: at.z };
  let lo = 1;
  let hi = 20000;
  for (let i = 0; i < 50; i++) {
    const mid = (lo + hi) / 2;
    if (projectedHeightPx(poseFor(target, mid, tilt), canvas, at, h) > targetPx) lo = mid;
    else hi = mid;
  }
  return poseFor(target, (lo + hi) / 2, tilt);
}
