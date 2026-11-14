// Lamp_Pool: one instanced flat decal of warm light on the asphalt at each gaslamp.
// No PointLight and no shadows (Requirement 6.3). Intensity is written into the instance colour.
// poolIntensity is pure and derived from lampIntensity, so the pool and the glow sphere flicker together.
import {
  AdditiveBlending, CircleGeometry, Color, DataTexture, InstancedMesh, LinearFilter, Matrix4, MeshBasicMaterial,
  Quaternion, RGBAFormat, SRGBColorSpace, UnsignedByteType, Vector3,
} from "three";
import { LAMP_MAX, LAMP_MIN, lampIntensity } from "./lamps";
import { BLOOM, MAIN } from "./pipeline/layers";
import type { Vec3 } from "./world";

export const POOL_RADIUS_M = 14;
export const POOL_BASE = 0.95;
export const POOL_MIN = 0.9;
export const POOL_MAX = 1.0;
export const POOL_SEGMENTS = 24;
export const POOL_Y = 0.12;
/** Just above the asphalt (0) and below the ground discs and pickups. */
export const POOL_RENDER_ORDER = 1;
export const POOL_TEXTURE_SIZE = 64;
export const POOL_TINT = "#ffb347";

/** Pool intensity in [0.9, 1.0]. Constant POOL_BASE under Reduce_Motion. */
export function poolIntensity(tick: number, index: number, seed: number, reduceMotion: boolean): number {
  if (reduceMotion) return POOL_BASE;
  const n = (lampIntensity(tick, index, seed, false) - LAMP_MIN) / (LAMP_MAX - LAMP_MIN);
  return POOL_MIN + (POOL_MAX - POOL_MIN) * Math.min(1, Math.max(0, n));
}

/** Radial gradient: opaque white centre fading smoothly to black at the rim. Needs no GL context. */
export function createPoolTexture(size = POOL_TEXTURE_SIZE): DataTexture {
  const data = new Uint8Array(size * size * 4);
  const half = (size - 1) / 2;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const d = Math.min(1, Math.hypot(x - half, y - half) / half);
      const f = (1 - d) * (1 - d);
      const v = Math.round(255 * f);
      const o = (y * size + x) * 4;
      data[o] = v; data[o + 1] = v; data[o + 2] = v; data[o + 3] = 255;
    }
  }
  const tex = new DataTexture(data, size, size, RGBAFormat, UnsignedByteType);
  tex.colorSpace = SRGBColorSpace;
  tex.minFilter = LinearFilter;
  tex.magFilter = LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

const M = new Matrix4();
const P = new Vector3();
const S = new Vector3(POOL_RADIUS_M, POOL_RADIUS_M, 1);
const C = new Color();
const TINT = new Color(POOL_TINT);
const FLAT = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2);

export type LampPools = { mesh: InstancedMesh };

export function createLampPools(lamps: readonly Vec3[]): LampPools {
  const material = new MeshBasicMaterial({
    map: createPoolTexture(), color: "#ffffff", blending: AdditiveBlending, transparent: true,
    depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
  const mesh = new InstancedMesh(new CircleGeometry(1, POOL_SEGMENTS), material, Math.max(lamps.length, 1));
  mesh.name = "lampPools";
  mesh.renderOrder = POOL_RENDER_ORDER;
  mesh.frustumCulled = false;
  mesh.count = lamps.length;
  mesh.layers.mask = MAIN; // not in the Bloom_Set (decision C2); the lamp heads carry the glow
  for (let i = 0; i < lamps.length; i++) {
    const lamp = lamps[i]!;
    P.set(lamp.x, POOL_Y, lamp.z);
    M.compose(P, FLAT, S);
    mesh.setMatrixAt(i, M);
    mesh.setColorAt(i, C.copy(TINT).multiplyScalar(POOL_BASE));
  }
  mesh.instanceMatrix.needsUpdate = true;
  return { mesh };
}

/** Writes this tick's intensity into the instance colours. No allocation. */
export function updateLampPools(pools: LampPools, tick: number, seed: number, reduceMotion: boolean): void {
  const mesh = pools.mesh;
  for (let i = 0; i < mesh.count; i++) {
    mesh.setColorAt(i, C.copy(TINT).multiplyScalar(poolIntensity(tick, i, seed, reduceMotion)));
  }
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
}

export function disposeLampPools(pools: LampPools): void {
  const material = pools.mesh.material as MeshBasicMaterial;
  pools.mesh.geometry.dispose();
  material.map?.dispose();
  material.dispose();
  pools.mesh.dispose();
}
