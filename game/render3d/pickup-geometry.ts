// Bone treat geometry (spec visual-pipeline-characters, task 4.1).
// Pure builders, no GL context needed. The pumpkin is added in task 4.2 (see pumpkin-geometry.ts if this grows).
//
// Bone: shaft cylinder (16 radial segments, 32 triangles) plus four lobe spheres (64 triangles each),
// 288 triangles, x extent 4.6 m (= TREAT_WIDTH_M, so pickupScale maths is unchanged), smooth normals.
import { BoxGeometry, CylinderGeometry, SphereGeometry } from "three";
import type { BufferGeometry } from "three";
import { mergeGeometries } from "./mesh-parts";
import { TREAT_WIDTH_M } from "./readability";

export const BONE_TRIANGLES_MAX = 300;
export const BONE_PROXY_TRIANGLES = 36;
export const BONE_AO_PROXY_TRIANGLES = 12;

export const BONE_SHAFT_RADIUS_M = 0.35;
export const BONE_SHAFT_LENGTH_M = 3.2;
export const BONE_RADIAL_SEGMENTS = 16;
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
      // Poles on the x axis so a vertex sits at the exact lobe tip (extent 4.6 m with only 3 rings).
      parts.push(new SphereGeometry(BONE_LOBE_RADIUS_M, BONE_RADIAL_SEGMENTS, 3).rotateZ(Math.PI / 2).translate(sx, 0, sz));
    }
  }
  return mergeGeometries(parts);
}

/**
 * Bloom and AO stand-in for the bone: a shaft box and one end box per end (3 boxes, 36 triangles).
 * Same 4.6 m extent as the bone.
 */
export function buildBoneProxyGeometry(): BufferGeometry {
  const endW = TREAT_WIDTH_M / 2 - BONE_LOBE_X_M + BONE_LOBE_RADIUS_M; // 1.1 m
  const endX = TREAT_WIDTH_M / 2 - endW / 2;
  const endD = 2 * (BONE_LOBE_Z_M + BONE_LOBE_RADIUS_M);
  return mergeGeometries([
    new BoxGeometry(BONE_SHAFT_LENGTH_M, 2 * BONE_SHAFT_RADIUS_M, 2 * BONE_SHAFT_RADIUS_M),
    new BoxGeometry(endW, endW, endD).translate(-endX, 0, 0),
    new BoxGeometry(endW, endW, endD).translate(endX, 0, 0),
  ]);
}

/** One box around the whole bone, for the AO normal/depth pass (12 triangles). */
export function buildBoneAoBoxGeometry(): BufferGeometry {
  const endW = TREAT_WIDTH_M / 2 - BONE_LOBE_X_M + BONE_LOBE_RADIUS_M;
  return new BoxGeometry(TREAT_WIDTH_M, endW, 2 * (BONE_LOBE_Z_M + BONE_LOBE_RADIUS_M));
}
