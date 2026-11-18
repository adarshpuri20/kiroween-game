// characters-feel-world task 9.4, updated in task 10.3: the camera-facing head quad as part of an Actor's Silhouette_Mask.
// The quad is screen-aligned, so under the orthographic play camera it is a disc of FACE_FILL x quad centred on the
// projected head anchor (the painted art fills about 90% of the quad; design F2).
// Task 10.3: the quad is the real `faceQuadSize` (face-size.ts, task 10.1), not the old Form footprint. The mask is drawn
// at actor scale 1 in model metres, but the quad rule has an absolute 28 m cap, so the quad is evaluated at the scale the
// actor has in the Gaslamp fit (FACE_MASK_SCALE) and divided back to model metres. Old value: quad = footprintM.
import { TILT_DEG } from "../../game/render3d/camera";
import { DRAC_SET } from "../../game/render3d/characters/drac";
import { headAnchor } from "../../game/render3d/characters/faces/face-quads";
import { faceMetrics, faceQuadSize } from "../../game/render3d/characters/faces/face-size";
import { FRANKY_SET } from "../../game/render3d/characters/franky";
import { MUMMIE_SET } from "../../game/render3d/characters/mummie";
import type { CharSet } from "../../game/render3d/characters/parts";
import { WOLFY } from "../../game/render3d/characters/wolfy";
import { WOODY } from "../../game/render3d/characters/woody";
import { MASK_SIZE, PX_PER_M, silhouetteMask, type Mask } from "./silhouette";

export const FACE_FILL = 0.9;
/** Atlas order, as face-layout FACE_ACTORS. */
const ACTOR_SETS: readonly CharSet[] = [WOODY, WOLFY, DRAC_SET, MUMMIE_SET, FRANKY_SET];
/**
 * Actor scale of each actor at the Gaslamp fit, 1536x864 (back-computed from the face-size-live output: quad / (ratio to
 * head) / head width; monsters 2.88, Woody 2.5; at 1920x1080 the monsters are 2.27). The cap only bites in the wide bodies.
 */
export const FACE_MASK_SCALE: readonly number[] = [2.5, 2.88, 2.88, 2.88, 2.88];

/** Real quad edge of the active Form in model metres (the scene quad divided by the actor scale). */
export function faceQuadModelM(set: CharSet): number {
  const k = ACTOR_SETS.indexOf(set);
  const metrics = k < 0 ? null : faceMetrics(set, k, "active");
  if (!metrics) return set.footprintM.active;
  const s = FACE_MASK_SCALE[k]!;
  return faceQuadSize(metrics, s) / s;
}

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
    r: (FACE_FILL * faceQuadModelM(set) * PX_PER_M) / 2,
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
