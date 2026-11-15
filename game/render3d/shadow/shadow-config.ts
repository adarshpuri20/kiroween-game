/**
 * Shadow configuration (visual-gothic-tracking task 2.1, Requirements 2.1, 2.2, 2.3, 2.7, 2.12).
 *
 * Pure: the same slab box, maximum height and tier give the same configuration. The orthographic frustum
 * is the light-space bound of the slab box extruded from the deck bottom to the maximum height, padded by
 * one texel, so it is fixed for a Stage and the map does not shimmer. No GL objects, no randomness.
 */
import type { QualityTier } from "../quality/tier-selector";
import { MAX_TOTAL_HEIGHT } from "../city/max-height";
import { DECK_BOTTOM_Y } from "../city/slab-mesh";
import { KEY_DIR, KEY_DISTANCE } from "../lighting";
import type { Vec3 } from "../world";

/** Slab bounding box in Scene_Space metres (x east, z south). */
export type SlabBox = { readonly minX: number; readonly maxX: number; readonly minZ: number; readonly maxZ: number };

/**
 * Tallest thing that casts: the 45 m wall limit plus the 14 m spire rise (design: MAX_TOTAL_HEIGHT).
 * Re-exports MAX_TOTAL_HEIGHT from city/max-height.ts (task 4.1).
 */
export const SHADOW_MAX_HEIGHT_M = MAX_TOTAL_HEIGHT;
export const SHADOW_MAP_SIZE: Readonly<Record<QualityTier, 0 | 2048 | 4096>> = Object.freeze({ high: 4096, medium: 2048, low: 0 });
export const SHADOW_BIAS = -0.0005;
export const SHADOW_NORMAL_BIAS_TEXELS = 1.5;
export const SHADOW_RADIUS_TEXELS = 2;

export type ShadowFrustum = { left: number; right: number; top: number; bottom: number; near: number; far: number };

export type ShadowConfig = {
  enabled: boolean;
  mapSize: 0 | 2048 | 4096;
  frustum: ShadowFrustum;
  lightPosition: Vec3;
  target: Vec3;
  bias: number;
  /** Metres. */
  normalBias: number;
  /** Soft edge radius in shadow-map texels. */
  radius: number;
  /** Metres per shadow-map texel across the frustum width (0 when shadows are off). */
  texelM: number;
};

type V = readonly [number, number, number];
const dot = (a: V, b: V): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a: V): V => {
  const l = Math.hypot(a[0], a[1], a[2]);
  return [a[0] / l, a[1] / l, a[2] / l];
};

/** Light-space axes: forward points from the light to the scene, right and up span the shadow plane. */
export function lightBasis(): { forward: V; right: V; up: V } {
  const forward = norm([-KEY_DIR[0], -KEY_DIR[1], -KEY_DIR[2]]);
  const right = norm(cross(forward, [0, 1, 0]));
  const up = cross(right, forward);
  return { forward, right, up };
}

export function shadowConfig(slab: SlabBox, maxHeight: number, tier: QualityTier): ShadowConfig {
  const mapSize = SHADOW_MAP_SIZE[tier];
  const cx = (slab.minX + slab.maxX) / 2;
  const cz = (slab.minZ + slab.maxZ) / 2;
  const cy = (DECK_BOTTOM_Y + maxHeight) / 2;
  const target: Vec3 = { x: cx, y: cy, z: cz };
  const corners: V[] = [];
  for (const x of [slab.minX, slab.maxX]) for (const y of [DECK_BOTTOM_Y, maxHeight]) for (const z of [slab.minZ, slab.maxZ]) corners.push([x, y, z]);
  let radius = 0;
  for (const c of corners) radius = Math.max(radius, Math.hypot(c[0] - cx, c[1] - cy, c[2] - cz));
  const distance = Math.max(KEY_DISTANCE, 2 * radius);
  const lightPosition: Vec3 = { x: cx + KEY_DIR[0] * distance, y: cy + KEY_DIR[1] * distance, z: cz + KEY_DIR[2] * distance };
  const { forward, right, up } = lightBasis();
  let l = Infinity;
  let r = -Infinity;
  let b = Infinity;
  let t = -Infinity;
  let n = Infinity;
  let f = -Infinity;
  for (const c of corners) {
    const d: V = [c[0] - lightPosition.x, c[1] - lightPosition.y, c[2] - lightPosition.z];
    const x = dot(d, right);
    const y = dot(d, up);
    const z = dot(d, forward);
    l = Math.min(l, x);
    r = Math.max(r, x);
    b = Math.min(b, y);
    t = Math.max(t, y);
    n = Math.min(n, z);
    f = Math.max(f, z);
  }
  const texel = mapSize > 0 ? Math.max(r - l, t - b) / mapSize : 0;
  const pad = texel;
  return {
    enabled: mapSize > 0,
    mapSize,
    frustum: { left: l - pad, right: r + pad, top: t + pad, bottom: b - pad, near: Math.max(0.1, n - pad), far: f + pad },
    lightPosition,
    target,
    bias: SHADOW_BIAS,
    normalBias: SHADOW_NORMAL_BIAS_TEXELS * texel,
    radius: SHADOW_RADIUS_TEXELS,
    texelM: texel,
  };
}
