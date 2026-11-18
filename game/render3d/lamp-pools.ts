// Lamp_Pool: one flat decal of warm light on the asphalt at each gaslamp. Since characters-feel-world task 3.9
// the pools are the lowest-index instances of the groundDiscs mesh (one draw call fewer), so there is no separate
// lampPools mesh, texture or material. No PointLight and no shadows (Requirement 6.3).
// The instance colour stays POOL_TINT; the flicker is written into aPool.y (inner fraction 0, intensity).
// poolIntensity is pure and derived from lampIntensity, so the pool and the glow sphere flicker together.
import { Color, Matrix4, Quaternion, Vector3 } from "three";
import { LAMP_MAX, LAMP_MIN, lampIntensity } from "./lamps";
import { POOL_PEAK_ALPHA, type GroundDiscs } from "./ground-discs";
import type { Vec3 } from "./world";

export const POOL_RADIUS_M = 14;
export const POOL_BASE = 0.95;
export const POOL_MIN = 0.9;
export const POOL_MAX = 1.0;
/**
 * Scale on aPool.y. The shader alpha is POOL_PEAK_ALPHA * aPool.y * (1 - r)^2, so this factor makes the pool
 * centre alpha equal poolIntensity (0.9 to 1.0): the amber centre matches the old additive pool on the dark
 * asphalt. The browser gate for M compares the look.
 */
export const POOL_ALPHA_SCALE = 1 / POOL_PEAK_ALPHA;
export const POOL_TINT = "#ffb347";

/** Pool intensity in [0.9, 1.0]. Constant POOL_BASE under Reduce_Motion. */
export function poolIntensity(tick: number, index: number, seed: number, reduceMotion: boolean): number {
  if (reduceMotion) return POOL_BASE;
  const n = (lampIntensity(tick, index, seed, false) - LAMP_MIN) / (LAMP_MAX - LAMP_MIN);
  return POOL_MIN + (POOL_MAX - POOL_MIN) * Math.min(1, Math.max(0, n));
}

const M = new Matrix4();
const P = new Vector3();
const S = new Vector3(POOL_RADIUS_M, POOL_RADIUS_M, 1);
const C = new Color(POOL_TINT);
const FLAT = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2);
/** Just above the asphalt, below the actor discs (instances after the lamp pools draw over these). */
const POOL_Y = 0.12;

/** Writes one pool per lamp into instances 0 to `lamps.length - 1` of the merged mesh (`discs.base` must match). */
export function createLampPools(discs: GroundDiscs, lamps: readonly Vec3[]): void {
  const n = Math.min(lamps.length, discs.lamps);
  for (let i = 0; i < n; i++) {
    const lamp = lamps[i]!;
    P.set(lamp.x, POOL_Y, lamp.z);
    M.compose(P, FLAT, S);
    discs.mesh.setMatrixAt(i, M);
    discs.mesh.setColorAt(i, C.set(POOL_TINT));
    discs.pool.setXY(i, 0, POOL_BASE * POOL_ALPHA_SCALE);
  }
  discs.mesh.instanceMatrix.needsUpdate = true;
  if (discs.mesh.instanceColor) discs.mesh.instanceColor.needsUpdate = true;
  discs.pool.needsUpdate = true;
}

/** Writes this tick's intensity into aPool.y of the lamp instances. No allocation. */
export function updateLampPools(discs: GroundDiscs, tick: number, seed: number, reduceMotion: boolean): void {
  for (let i = 0; i < discs.lamps; i++) {
    discs.pool.setXY(i, 0, poolIntensity(tick, i, seed, reduceMotion) * POOL_ALPHA_SCALE);
  }
  discs.pool.needsUpdate = true;
}
