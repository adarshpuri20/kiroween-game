// Contact blobs for the Medium and Low tiers: one instanced mesh of soft dark blobs, one under each actor
// (Woody and four Monsters) and each pumpkin (four). Hidden in High, where GTAO draws contact shadows.
import {
  CircleGeometry, DataTexture, InstancedMesh, LinearFilter, Matrix4, MeshBasicMaterial, Quaternion, RGBAFormat,
  UnsignedByteType, Vector3,
} from "three";
import { MAIN } from "./pipeline/layers";
import type { QualityTier } from "./quality/tier-selector";

export const BLOB_COUNT = 9;
export const BLOB_TEXTURE_SIZE = 64;
export const BLOB_Y = 0.1;
/** Above the asphalt (0) and the lamp pools (1), below the ground discs (10). */
export const BLOB_RENDER_ORDER = 2;
export const BLOB_MAX_ALPHA = 0.55;

/** True when the blobs are drawn: every tier except high. */
export function blobsVisible(tier: QualityTier): boolean {
  return tier !== "high";
}

/** 64x64 alpha gradient: dark centre fading smoothly to transparent at the rim. Needs no GL context. */
export function createBlobTexture(size = BLOB_TEXTURE_SIZE): DataTexture {
  const data = new Uint8Array(size * size * 4);
  const half = (size - 1) / 2;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const d = Math.min(1, Math.hypot(x - half, y - half) / half);
      const f = (1 - d) * (1 - d) * (3 - 2 * (1 - d));
      const o = (y * size + x) * 4;
      data[o] = 0; data[o + 1] = 0; data[o + 2] = 0;
      data[o + 3] = Math.round(255 * BLOB_MAX_ALPHA * f);
    }
  }
  const tex = new DataTexture(data, size, size, RGBAFormat, UnsignedByteType);
  tex.minFilter = LinearFilter;
  tex.magFilter = LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

const M = new Matrix4();
const P = new Vector3();
const S = new Vector3();
const FLAT = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2);

/**
 * Actor blob diameter as a multiple of the actor footprint, per tier (task 12.3). High draws no blobs. At Medium and
 * Low the blob is a circle that the frame check's ID frame classes `other` over the actor's ground disc (the blob is
 * drawn in the transparent pass, after the disc), so the disc colour under it counts in the FC5 ring. Medium's
 * Mummie has the lightest disc (signature gold), so Medium draws a tighter blob: 0.78 = 0.6 x the old 1.3. The
 * soft falloff is mostly under the actor, so the visible contact shadow changes little. High and Low keep 1.3.
 */
export const BLOB_ACTOR_SCALE_BY_TIER: Readonly<Record<QualityTier, number>> = { high: 1.3, medium: 0.78, low: 1.3 };

export type ContactBlobs = { mesh: InstancedMesh; /** Actor blob diameter / footprint, set by `setBlobTier`. */ actorScale: number };

export function createContactBlobs(tier: QualityTier): ContactBlobs {
  const material = new MeshBasicMaterial({
    map: createBlobTexture(), color: "#000000", transparent: true, depthWrite: false, fog: false,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
  });
  const mesh = new InstancedMesh(new CircleGeometry(1, 24), material, BLOB_COUNT);
  mesh.name = "contactBlobs";
  mesh.renderOrder = BLOB_RENDER_ORDER;
  mesh.frustumCulled = false;
  mesh.count = BLOB_COUNT;
  mesh.layers.mask = MAIN;
  const blobs: ContactBlobs = { mesh, actorScale: BLOB_ACTOR_SCALE_BY_TIER[tier] };
  for (let i = 0; i < BLOB_COUNT; i++) hideBlob(blobs, i);
  setBlobTier(blobs, tier);
  return blobs;
}

/** Shows or hides the whole blob mesh for the tier. */
export function setBlobTier(blobs: ContactBlobs, tier: QualityTier): void {
  blobs.mesh.visible = blobsVisible(tier);
  blobs.actorScale = BLOB_ACTOR_SCALE_BY_TIER[tier];
}

/** Places blob `index` under a point at Scene_Space (x, z) with the given diameter in metres. */
export function writeBlob(blobs: ContactBlobs, index: number, x: number, z: number, diameter: number): void {
  const r = diameter / 2;
  P.set(x, BLOB_Y, z);
  S.set(r, r, 1);
  M.compose(P, FLAT, S);
  blobs.mesh.setMatrixAt(index, M);
  blobs.mesh.instanceMatrix.needsUpdate = true;
}

/** Collapses a blob to nothing (an eaten pumpkin, an absent actor). */
export function hideBlob(blobs: ContactBlobs, index: number): void {
  M.makeScale(0, 0, 0);
  blobs.mesh.setMatrixAt(index, M);
  blobs.mesh.instanceMatrix.needsUpdate = true;
}

export function disposeContactBlobs(blobs: ContactBlobs): void {
  const material = blobs.mesh.material as MeshBasicMaterial;
  blobs.mesh.geometry.dispose();
  material.map?.dispose();
  material.dispose();
  blobs.mesh.dispose();
}
