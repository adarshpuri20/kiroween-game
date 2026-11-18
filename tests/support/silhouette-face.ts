// characters-feel-world task 9.4: the camera-facing head quad as part of an Actor's Silhouette_Mask.
// The quad is screen-aligned, so under the orthographic play camera it is a disc of FACE_FILL x D centred on the
// projected head anchor (D = active footprint, the painted art fills about 90% of the quad; design F2).
import { TILT_DEG } from "../../game/render3d/camera";
import { headAnchor } from "../../game/render3d/characters/faces/face-quads";
import type { CharSet } from "../../game/render3d/characters/parts";
import { MASK_SIZE, PX_PER_M, silhouetteMask, type Mask } from "./silhouette";

export const FACE_FILL = 0.9;

/** Pixel centre and radius of the face disc for `set` turned to `facing` after its own `frontYaw`. */
export function faceDisc(set: CharSet, facing: number, frontYaw: number, tiltDeg = TILT_DEG): { x: number; y: number; r: number } {
  const anchor = headAnchor(set, "active", facing + frontYaw);
  if (!anchor) return { x: MASK_SIZE / 2, y: MASK_SIZE / 2, r: 0 };
  const t = (tiltDeg * Math.PI) / 180;
  const centreY = set.heightM.active / 2;
  // Screen up under a camera tilted `t` from vertical, looking at (0, centreY, 0): (0, sin t, -cos t).
  const up = (anchor.pos.y - centreY) * Math.sin(t) - anchor.pos.z * Math.cos(t);
  return {
    x: MASK_SIZE / 2 + anchor.pos.x * PX_PER_M,
    y: MASK_SIZE / 2 - up * PX_PER_M,
    r: (FACE_FILL * anchor.size * PX_PER_M) / 2,
  };
}

/** `silhouetteMask` with the head quad's disc added. */
export function silhouetteMaskWithFace(set: CharSet, facing: number, frontYaw: number, tiltDeg = TILT_DEG): Mask {
  const mask = silhouetteMask(set, facing, frontYaw, tiltDeg);
  const d = faceDisc(set, facing, frontYaw, tiltDeg);
  for (let y = 0; y < MASK_SIZE; y++) {
    for (let x = 0; x < MASK_SIZE; x++) {
      if ((x + 0.5 - d.x) ** 2 + (y + 0.5 - d.y) ** 2 <= d.r * d.r) mask.data[y * MASK_SIZE + x] = 1;
    }
  }
  return mask;
}
