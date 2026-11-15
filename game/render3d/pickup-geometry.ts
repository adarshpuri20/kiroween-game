// Bone treat geometry (spec visual-pipeline-characters, task 4.1).
// Pure builders, no GL context needed. The pumpkin is added in task 4.2 (see pumpkin-geometry.ts if this grows).
//
// Bone (visual-gothic-tracking task 12.1): open-ended shaft cylinder (8 radial segments, 16 triangles) plus four
// lobe spheres SphereGeometry(0.55, 4, 2) (8 triangles each), 48 triangles, x extent 4.6 m (= TREAT_WIDTH_M, so
// pickupScale maths is unchanged), smooth normals. The bloom and AO proxy is the 12-triangle box.
import { BoxGeometry, CylinderGeometry, SphereGeometry } from "three";
import type { BufferGeometry } from "three";
import { mergeGeometries } from "./mesh-parts";
import { TREAT_WIDTH_M } from "./readability";

export const BONE_TRIANGLES_MAX = 60;
export const BONE_AO_PROXY_TRIANGLES = 12;

export const BONE_SHAFT_RADIUS_M = 0.35;
export const BONE_SHAFT_LENGTH_M = 3.2;
export const BONE_RADIAL_SEGMENTS = 8;
export const BONE_LOBE_WIDTH_SEGMENTS = 4;
export const BONE_LOBE_HEIGHT_SEGMENTS = 2;
export const BONE_LOBE_RADIUS_M = 0.55;
export const BONE_LOBE_X_M = 1.75;
export const BONE_LOBE_Z_M = 0.3;

/** Triangle count of an indexed geometry (or of a non-indexed one). */
export function triangleCount(g: BufferGeometry): number {
  const index = g.getIndex();
  return (index ? index.count : g.getAttribute("position").count) / 3;
}

/** The full bone: one merged geometry, centred on the origin, long axis along x. */
export function buildBoneGeometry(): BufferGeometry {
  const parts: BufferGeometry[] = [
    new CylinderGeometry(BONE_SHAFT_RADIUS_M, BONE_SHAFT_RADIUS_M, BONE_SHAFT_LENGTH_M, BONE_RADIAL_SEGMENTS, 1, true).rotateZ(
      Math.PI / 2,
    ),
  ];
  for (const sx of [-BONE_LOBE_X_M, BONE_LOBE_X_M]) {
    for (const sz of [-BONE_LOBE_Z_M, BONE_LOBE_Z_M]) {
      // Poles on the x axis so a vertex sits at the exact lobe tip (extent 4.6 m with only 2 rings).
      parts.push(
        new SphereGeometry(BONE_LOBE_RADIUS_M, BONE_LOBE_WIDTH_SEGMENTS, BONE_LOBE_HEIGHT_SEGMENTS)
          .rotateZ(Math.PI / 2)
          .translate(sx, 0, sz),
      );
    }
  }
  return mergeGeometries(parts);
}

/** One box around the whole bone: the bloom and AO proxy (12 triangles). */
export function buildBoneAoBoxGeometry(): BufferGeometry {
  const endW = TREAT_WIDTH_M / 2 - BONE_LOBE_X_M + BONE_LOBE_RADIUS_M;
  return new BoxGeometry(TREAT_WIDTH_M, endW, 2 * (BONE_LOBE_Z_M + BONE_LOBE_RADIUS_M));
}
