// Ground discs: one instanced flat circle under each actor, drawn after buildings with depth testing off so a
// disc always shows even when a building hides part of the actor. Unlit, so fog and lights never dim it.
// The same mesh also carries the Tracking_Spotlight pools (Spec C task 9.2) and the gaslamp Lamp_Pools
// (characters-feel-world task 3.9). Instance order: lamp pools (0 to base - 1), actor discs, spotlight pools;
// later instances draw over earlier ones. One draw call. A per-instance `aPool` attribute (inner fraction, intensity) turns a pool instance
// into a ring that fades out; a disc instance has inner fraction -1 and stays fully opaque.
// writeDisc writes into existing buffers only (no per-frame allocation once a colour has been seen).
import {
  AddEquation, CircleGeometry, Color, CustomBlending, InstancedBufferAttribute, InstancedMesh, Matrix4,
  MeshBasicMaterial, OneFactor, OneMinusSrcAlphaFactor, Quaternion, SrcAlphaFactor, Vector3,
} from "three";
import { DISC_RENDER_ORDER } from "./readability";

export const DISC_Y = 0.08;
export const DISC_SEGMENTS = 24;
/** Peak pool alpha at the disc edge. */
export const POOL_PEAK_ALPHA = 0.75; // was 0.55

const M = new Matrix4();
const P = new Vector3();
const S = new Vector3();
const C = new Color();
// CircleGeometry lies in the XY plane; turn it flat onto the ground.
const FLAT = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2);

export type GroundDiscs = {
  mesh: InstancedMesh;
  colours: (string | null)[];
  /** Number of actor disc instances; disc `i` is instance `base + i`, spotlight pool `k` is `base + capacity + k`. */
  capacity: number;
  /** Instances before the actor discs: lamp pools, then portal glows (`lamps + portals`). Actor disc `i` is `base + i`. */
  base: number;
  /** Lamp-pool instances at indices 0 to `lamps - 1`. */
  lamps: number;
  /** Portal-glow instances at indices `lamps` to `base - 1` (characters-feel-world task 8.15). */
  portals: number;
  /** Per-instance (inner fraction, intensity); inner fraction -1 marks a disc. */
  pool: InstancedBufferAttribute;
};

/** Pool alpha: 0 inside the disc edge, then 0.75 x intensity x (1 - t)^2 out to the pool edge. */
export function patchPoolShader(shader: { vertexShader: string; fragmentShader: string }): void {
  shader.vertexShader = shader.vertexShader
    .replace("void main() {", "attribute vec2 aPool;\nvarying vec2 vPool;\nvarying vec2 vPoolLocal;\nvoid main() {")
    .replace("#include <begin_vertex>", "#include <begin_vertex>\nvPool = aPool;\nvPoolLocal = position.xy;");
  shader.fragmentShader = shader.fragmentShader
    .replace("void main() {", "varying vec2 vPool;\nvarying vec2 vPoolLocal;\nvoid main() {")
    .replace(
      "#include <color_fragment>",
      `#include <color_fragment>
if (vPool.x <= -1.5) {
  diffuseColor.a = vPool.y;
} else if (vPool.x >= 0.0) {
  float poolR = length(vPoolLocal);
  float poolT = clamp((poolR - vPool.x) / max(1.0 - vPool.x, 1e-4), 0.0, 1.0);
  float poolFade = (1.0 - poolT) * (1.0 - poolT);
  diffuseColor.a = poolR < vPool.x ? 0.0 : ${POOL_PEAK_ALPHA.toFixed(2)} * vPool.y * poolFade;
}`,
    );
}

/**
 * `lampCount` lamp-pool instances are reserved at the lowest indices (filled by `createLampPools`), then
 * `portalCount` portal glows (filled by `createPortalGlows`), then the actor discs, then the spotlight pools.
 */
export function createGroundDiscs(capacity: number, lampCount = 0, portalCount = 0): GroundDiscs {
  const lamps = Math.max(lampCount, 0);
  const portals = Math.max(portalCount, 0);
  const base = lamps + portals;
  const cap = Math.max(capacity, 1);
  const total = base + cap * 2;
  const geometry = new CircleGeometry(1, DISC_SEGMENTS);
  // transparent stays false so the mesh keeps its opaque-list place (render order 10, before the actors);
  // custom blending still blends the pool alpha. Discs write alpha 1, so they stay opaque.
  const material = new MeshBasicMaterial({
    color: "#ffffff", depthTest: false, depthWrite: false, fog: false, transparent: false,
    blending: CustomBlending, blendEquation: AddEquation,
    blendSrc: SrcAlphaFactor, blendDst: OneMinusSrcAlphaFactor, blendSrcAlpha: OneFactor, blendDstAlpha: OneMinusSrcAlphaFactor,
  });
  material.onBeforeCompile = patchPoolShader;
  material.customProgramCacheKey = () => "groundDiscsPool";
  const pool = new InstancedBufferAttribute(new Float32Array(total * 2), 2);
  geometry.setAttribute("aPool", pool);
  const mesh = new InstancedMesh(geometry, material, total);
  mesh.name = "groundDiscs";
  mesh.renderOrder = DISC_RENDER_ORDER;
  mesh.frustumCulled = false;
  mesh.count = total;
  const colours: (string | null)[] = [];
  for (let i = 0; i < total; i++) {
    colours.push(null);
    M.makeScale(0, 0, 0);
    mesh.setMatrixAt(i, M);
    mesh.setColorAt(i, C.set("#ffffff"));
    pool.setXY(i, i >= base && i < base + cap ? -1 : i >= lamps && i < base ? -2 : 0, 0);
  }
  return { mesh, colours, capacity: cap, base, lamps, portals, pool };
}

function place(discs: GroundDiscs, slot: number, x: number, z: number, diameter: number, colour: string): void {
  placeInstance(discs, discs.base + slot, x, z, diameter, colour);
}

/** Places raw instance `index` (any range) flat at (x, z). */
export function placeInstance(
  discs: GroundDiscs, index: number, x: number, z: number, diameter: number, colour: string,
): void {
  const r = diameter / 2;
  P.set(x, DISC_Y, z);
  S.set(r, r, 1);
  M.compose(P, FLAT, S);
  discs.mesh.setMatrixAt(index, M);
  discs.mesh.instanceMatrix.needsUpdate = true;
  if (discs.colours[index] !== colour) {
    discs.colours[index] = colour;
    discs.mesh.setColorAt(index, C.set(colour));
    if (discs.mesh.instanceColor) discs.mesh.instanceColor.needsUpdate = true;
  }
}

/** Places disc `index` at Scene_Space (x, z) with the given diameter in metres and colour. */
export function writeDisc(
  discs: GroundDiscs, index: number, x: number, z: number, diameter: number, colour: string,
): void {
  place(discs, index, x, z, diameter, colour);
}

/**
 * Places pool `slot` (0 to capacity - 1) at (x, z). `diameter` is the pool diameter, `discDiameter` the actor's
 * disc diameter (the pool is clear inside it). A zero diameter hides the pool.
 */
export function writePool(
  discs: GroundDiscs, slot: number, x: number, z: number, diameter: number, discDiameter: number,
  colour: string, intensity: number,
): void {
  place(discs, discs.capacity + slot, x, z, diameter, colour);
  const inner = diameter > 0 ? Math.min(discDiameter / diameter, 1) : 0;
  discs.pool.setXY(discs.base + discs.capacity + slot, inner, intensity);
  discs.pool.needsUpdate = true;
}

export function disposeGroundDiscs(discs: GroundDiscs): void {
  discs.mesh.geometry.dispose();
  (discs.mesh.material as MeshBasicMaterial).dispose();
  discs.mesh.dispose();
}
