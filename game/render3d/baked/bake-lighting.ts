// Baked_Lighting maths (Requirement 21). Pure: no Three.js, no I/O, no Math.random.
// Ambient occlusion and warm lamp light are folded into linear vertex colours once, at scene build.
//   colour = albedo * ao + tint * POOL_GAIN * poolFalloff(nearest lamp)
//
// POOL_GAIN tuning (task 2.5, re-tuned in visual-city-shape task 13.1 for the brighter Band B light,
// with pipeline/shading-model.ts): the ground, sidewalk and asphalt at a lamp base (ao = 1, falloff = 1)
// render at or below BAKE_POOL_PEAK_LUM = 0.06. The pool term is added to the albedo, so it scales with
// the light; the brighter key light needs a smaller gain. Measured peak (asphalt / sidewalk / slab top)
// at gain 0.03: about 0.039 / 0.058 / 0.044. The sidewalk is the limiter.
//
// Bake time on the Gaslamp Stage: see BAKE_TIME_MS note in bake-apply.ts.
import { hexToLinear } from "../pipeline/shading-model";
import type { Vec3 } from "../visibility";

export const BAKE = {
  /** Ground and street AO fades out this far from a building footprint. */
  AO_RADIUS_M: 6,
  /** Multiplier at a building base (1 = no occlusion). */
  AO_MIN: 0.55,
  /** Wall AO fades out this far above the base. */
  WALL_AO_HEIGHT_M: 10,
  WALL_AO_MIN: 0.6,
  /** Same radius as the Lamp_Pool decal. */
  POOL_RADIUS_M: 14,
  /** Warm gaslight, converted to linear at use. */
  POOL_TINT: "#ffb454",
  /** Tuned so the baked ground peak renders at BAKE_POOL_PEAK_LUM or below (see header). */
  POOL_GAIN: 0.03,
  /** Rendered luminance cap of the ground at a lamp base. */
  BAKE_POOL_PEAK_LUM: 0.06,
  /**
   * Maximum triangle edge inside a lamp zone. The design value 4 adds about 50,000 triangles on
   * the Gaslamp Stage (38 lamps, overlapping junction ribbons), far over ENV_EXTRA_TRIANGLES_MAX.
   * Measured extra triangles on sidewalk + asphalt: CELL_M 4: 50k, 8: 16k, 12: 9.1k, 14: 7.4k, 16: 5k.
   * 14 is the smallest value under the cap. A junction vertex sits at every lamp, so the pool peak is exact.
   */
  CELL_M: 14,
  ENV_EXTRA_TRIANGLES_MAX: 8000,
} as const;

/** The pool tint in linear RGB. */
export const POOL_TINT_LINEAR: Vec3 = hexToLinear(BAKE.POOL_TINT);

function clamp01(x: number): number {
  return x < 0 ? 0 : x > 1 ? 1 : x;
}

function smoothstep(t: number): number {
  const c = clamp01(t);
  return c * c * (3 - 2 * c);
}

/** 1 far from buildings, AO_MIN at a footprint edge. Smooth, non-decreasing with distance. */
export function aoFactorGround(distToFootprintM: number): number {
  if (!(distToFootprintM > 0)) return BAKE.AO_MIN;
  return BAKE.AO_MIN + (1 - BAKE.AO_MIN) * smoothstep(distToFootprintM / BAKE.AO_RADIUS_M);
}

/** WALL_AO_MIN at the base, 1 at WALL_AO_HEIGHT_M and above. */
export function aoFactorWall(heightAboveBaseM: number): number {
  if (!(heightAboveBaseM > 0)) return BAKE.WALL_AO_MIN;
  return BAKE.WALL_AO_MIN + (1 - BAKE.WALL_AO_MIN) * smoothstep(heightAboveBaseM / BAKE.WALL_AO_HEIGHT_M);
}

/** Smooth fall-off in [0, 1]: 1 at the lamp, 0 at and beyond POOL_RADIUS_M. `(1 - (d/R)^2)^2`. */
export function poolFalloff(distToLampM: number): number {
  if (!(distToLampM < BAKE.POOL_RADIUS_M)) return 0;
  if (!(distToLampM > 0)) return 1;
  const q = distToLampM / BAKE.POOL_RADIUS_M;
  const f = 1 - q * q;
  return f * f;
}

/** colour = albedo * ao + tint * POOL_GAIN * poolFalloff(nearest lamp). Linear RGB in, linear RGB out. */
export function bakeVertexColour(albedoLinear: Vec3, ao: number, nearestLampDistM: number): Vec3 {
  const k = BAKE.POOL_GAIN * poolFalloff(nearestLampDistM);
  return [
    albedoLinear[0] * ao + POOL_TINT_LINEAR[0] * k,
    albedoLinear[1] * ao + POOL_TINT_LINEAR[1] * k,
    albedoLinear[2] * ao + POOL_TINT_LINEAR[2] * k,
  ];
}
