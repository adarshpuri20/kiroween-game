// Bone and pumpkin instanced meshes and their per-frame update (spec visual-pipeline-characters, task 4.3).
// Update functions write into existing instance buffers only: no allocation in the update path.
import { InstancedMesh, Matrix4, Quaternion, Vector3 } from "three";
import type { BufferGeometry, Material, MeshBasicMaterial } from "three";
import { buildBoneAoBoxGeometry, buildBoneGeometry, buildBoneProxyGeometry } from "./pickup-geometry";
import { bobOffset, PUMPKIN_HOVER_M, spinYaw, TREAT_HOVER_M } from "./pickup-motion";
import { powerUpPulseScale, pumpkinGlow, visiblePowerUpIndices, visibleTreatIndices } from "./pickups";
import { AO, BLOOM, MAIN, PROXY } from "./pipeline/layers";
import { buildPumpkinBodyGeometry, buildPumpkinFaceGeometry } from "./pumpkin-geometry";
import { PICKUP_RENDER_ORDER } from "./readability";
import type { Materials } from "./materials";
import type { Vec3 } from "./world";

export type Pickups = {
  mesh: InstancedMesh;
  base: readonly Vec3[];
  ref: readonly boolean[] | null;
  left: number;
  ids: Int32Array;
  /** Scale and Reduce_Motion setting the instance matrices were last written with. */
  scale: number;
  motion: boolean | null;
};

/** The pickup part of Props. */
export type PickupSet = {
  treats: Pickups;
  treatProxy: InstancedMesh;
  treatAoProxy: InstancedMesh;
  powerUps: Pickups;
  powerUpFace: InstancedMesh;
  faceMaterial: MeshBasicMaterial;
};

const M = new Matrix4();
const P = new Vector3();
const S = new Vector3();
const Q = new Quaternion();
const AXIS_Y = new Vector3(0, 1, 0);

function make(g: BufferGeometry, m: Material, n: number, name: string, mask: number): InstancedMesh {
  const mesh = new InstancedMesh(g, m, Math.max(n, 1));
  mesh.name = name;
  mesh.count = n;
  mesh.frustumCulled = false;
  mesh.renderOrder = PICKUP_RENDER_ORDER;
  mesh.layers.mask = mask;
  return mesh;
}

function pickups(mesh: InstancedMesh, base: readonly Vec3[]): Pickups {
  return { mesh, base, ref: null, left: -1, ids: new Int32Array(0), scale: 1, motion: null };
}

export function createPickupMeshes(treats: readonly Vec3[], powerUps: readonly Vec3[], m: Materials): PickupSet {
  const bones = make(buildBoneGeometry(), m.treat, treats.length, "treats", MAIN);
  // Bloom proxy (36 triangles) on BLOOM only; AO proxy (12-triangle box) on AO only. One shared instance buffer.
  const treatProxy = make(buildBoneProxyGeometry(), m.treatProxy, treats.length, "treatProxy", BLOOM | PROXY);
  treatProxy.instanceMatrix = bones.instanceMatrix;
  const treatAoProxy = make(buildBoneAoBoxGeometry(), m.treatProxy, treats.length, "treatAoProxy", AO | PROXY);
  treatAoProxy.instanceMatrix = bones.instanceMatrix;
  const body = make(buildPumpkinBodyGeometry(), m.pumpkin, powerUps.length, "powerUps", MAIN | AO);
  const face = make(buildPumpkinFaceGeometry(), m.pumpkinFace, powerUps.length, "powerUpFace", MAIN | BLOOM);
  face.instanceMatrix = body.instanceMatrix;
  return {
    treats: pickups(bones, treats),
    treatProxy,
    treatAoProxy,
    powerUps: pickups(body, powerUps),
    powerUpFace: face,
    faceMaterial: m.pumpkinFace,
  };
}

function refresh(p: Pickups, eaten: readonly boolean[], left: number, ids: (e: readonly boolean[]) => Int32Array): boolean {
  if (p.ref === eaten && p.left === left) return false;
  p.ref = eaten;
  p.left = left;
  p.ids = ids(eaten);
  p.mesh.count = p.ids.length;
  return true;
}

function write(p: Pickups, hover: number, scale: number, tick: number, reduceMotion: boolean): void {
  for (let k = 0; k < p.ids.length; k++) {
    const id = p.ids[k] as number;
    const b = p.base[id] as Vec3;
    P.set(b.x, hover * scale + bobOffset(tick, id, reduceMotion) * scale, b.z);
    Q.setFromAxisAngle(AXIS_Y, spinYaw(tick, id, reduceMotion));
    S.set(scale, scale, scale);
    M.compose(P, Q, S);
    p.mesh.setMatrixAt(k, M);
  }
  p.mesh.instanceMatrix.needsUpdate = true;
}

/** Forces both pickup buffers to be rewritten on the next update (after a refit). */
export function markPickupsDirty(props: PickupSet): void {
  props.treats.ref = null;
  props.powerUps.ref = null;
}

/**
 * Bobbing and spinning pickups are rewritten every frame. With Reduce_Motion on they are written only when the
 * eaten set, the pickup scale or the setting changes, at fixed hover and (for pumpkins) pulse scale 1.
 * Hover heights scale with the pickup scale so the pickups stay clear of the ground at any size.
 */
export function updatePickups(
  props: PickupSet, treatsEaten: readonly boolean[], treatsLeft: number, powerUpsTaken: readonly boolean[],
  tick: number, reduceMotion: boolean, treatScale = 1, powerUpScale = 1,
): void {
  const t = props.treats;
  const tChanged = refresh(t, treatsEaten, treatsLeft, visibleTreatIndices);
  if (!reduceMotion || tChanged || t.scale !== treatScale || t.motion !== reduceMotion) {
    t.scale = treatScale;
    t.motion = reduceMotion;
    write(t, TREAT_HOVER_M, treatScale, tick, reduceMotion);
  }
  props.treatProxy.count = t.mesh.count;
  props.treatAoProxy.count = t.mesh.count;

  const p = props.powerUps;
  let taken = 0;
  for (let i = 0; i < powerUpsTaken.length; i++) if (powerUpsTaken[i]) taken++;
  const pChanged = refresh(p, powerUpsTaken, taken, visiblePowerUpIndices);
  if (!reduceMotion || pChanged || p.scale !== powerUpScale || p.motion !== reduceMotion) {
    p.scale = powerUpScale;
    p.motion = reduceMotion;
    write(p, PUMPKIN_HOVER_M, powerUpScale * powerUpPulseScale(tick, reduceMotion), tick, reduceMotion);
  }
  props.powerUpFace.count = p.mesh.count;
  props.faceMaterial.color.setScalar(pumpkinGlow(tick, reduceMotion));
}
