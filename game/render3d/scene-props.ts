// Instanced props: gaslamps (post + glow), treats, power-up pumpkins and bats.
// Update functions write into existing instance buffers only (no per-frame allocation of GPU data).
import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CylinderGeometry,
  Euler,
  Group,
  InstancedMesh,
  Matrix4,
  Quaternion,
  SphereGeometry,
  Vector3,
} from "three";
import type { CanvasSize, Extent } from "../render/layout";
import type { CameraPose } from "./camera";
import { BAT_COUNT, batAt, batAvoidsActors, batCount } from "./bats";
import { lampIntensity } from "./lamps";
import type { Materials } from "./materials";
import { mergeGeometries } from "./mesh-parts";
import { powerUpPulseScale, visiblePowerUpIndices, visibleTreatIndices } from "./pickups";
import { PICKUP_RENDER_ORDER } from "./readability";
import type { SceneData } from "./scene-data";
import type { Vec3 } from "./world";

export const LAMP_POST_HEIGHT = 9;
const TREAT_Y = 1.6;
const PUMPKIN_Y = 2.4;
const ACTOR_RADIUS_PX = 8;

const M = new Matrix4();
const P = new Vector3();
const S = new Vector3();
const Q = new Quaternion();
const E = new Euler();
const UNIT = new Quaternion();

type Pickups = {
  mesh: InstancedMesh;
  base: readonly Vec3[];
  ref: readonly boolean[] | null;
  left: number;
  ids: Int32Array;
  /** Scale the instance matrices were last written with. */
  scale: number;
};

export type Props = {
  lampPosts: InstancedMesh;
  lampGlow: InstancedMesh;
  lamps: readonly Vec3[];
  treats: Pickups;
  powerUps: Pickups;
  bats: InstancedMesh;
};

function boneGeometry(): BufferGeometry {
  const parts: BufferGeometry[] = [new BoxGeometry(3.4, 0.8, 0.8)];
  for (const sx of [-1.7, 1.7]) for (const sz of [-0.45, 0.45]) parts.push(new SphereGeometry(0.6, 6, 4).translate(sx, 0, sz));
  return mergeGeometries(parts);
}

function pumpkinGeometry(): BufferGeometry {
  const body = new SphereGeometry(2.4, 8, 6).scale(1, 0.82, 1);
  const stem = new BoxGeometry(0.7, 1, 0.7).translate(0, 2.2, 0);
  return mergeGeometries([body, stem]);
}

function batGeometry(): BufferGeometry {
  const g = new BufferGeometry();
  const v = [0, 0, 0.5, 0, 0, -0.5, -1.2, 0.2, 0, 0, 0, -0.5, 0, 0, 0.5, 1.2, 0.2, 0];
  g.setAttribute("position", new BufferAttribute(new Float32Array(v), 3));
  return g;
}

function instanced(g: BufferGeometry, m: Materials[keyof Materials], n: number, name: string): InstancedMesh {
  const mesh = new InstancedMesh(g, m as never, Math.max(n, 1));
  mesh.name = name;
  mesh.count = n;
  mesh.frustumCulled = false;
  return mesh;
}

function pickups(g: BufferGeometry, m: Materials[keyof Materials], base: readonly Vec3[], name: string): Pickups {
  const mesh = instanced(g, m, base.length, name);
  mesh.renderOrder = PICKUP_RENDER_ORDER;
  return { mesh, base, ref: null, left: -1, ids: new Int32Array(0), scale: 1 };
}

export function createProps(data: SceneData, m: Materials, parent: Group): Props {
  const n = data.lamps.length;
  const lampPosts = instanced(new CylinderGeometry(0.35, 0.5, LAMP_POST_HEIGHT, 6).translate(0, LAMP_POST_HEIGHT / 2, 0), m.lampPost, n, "lampPosts");
  const lampGlow = instanced(new SphereGeometry(1, 6, 4), m.lampGlow, n, "lampGlow");
  for (let i = 0; i < n; i++) {
    const l = data.lamps[i] as Vec3;
    M.makeTranslation(l.x, 0, l.z);
    lampPosts.setMatrixAt(i, M);
  }
  lampPosts.instanceMatrix.needsUpdate = true;
  const props: Props = {
    lampPosts,
    lampGlow,
    lamps: data.lamps,
    treats: pickups(boneGeometry(), m.treat, data.treats, "treats"),
    powerUps: pickups(pumpkinGeometry(), m.pumpkin, data.powerUps, "powerUps"),
    bats: instanced(batGeometry(), m.bat, BAT_COUNT, "bats"),
  };
  props.bats.count = 0;
  parent.add(lampPosts, lampGlow, props.treats.mesh, props.powerUps.mesh, props.bats);
  return props;
}

export function updateLamps(props: Props, tick: number, seed: number, reduceMotion: boolean): void {
  for (let i = 0; i < props.lamps.length; i++) {
    const l = props.lamps[i] as Vec3;
    const s = 2.4 * lampIntensity(tick, i, seed, reduceMotion);
    P.set(l.x, LAMP_POST_HEIGHT + 0.6, l.z);
    S.set(s, s, s);
    M.compose(P, UNIT, S);
    props.lampGlow.setMatrixAt(i, M);
  }
  props.lampGlow.instanceMatrix.needsUpdate = true;
}

function refresh(p: Pickups, eaten: readonly boolean[], left: number, ids: (e: readonly boolean[]) => Int32Array): boolean {
  if (p.ref === eaten && p.left === left) return false;
  p.ref = eaten;
  p.left = left;
  p.ids = ids(eaten);
  p.mesh.count = p.ids.length;
  return true;
}

function writePickups(p: Pickups, y: number, scale: number): void {
  S.set(scale, scale, scale);
  for (let k = 0; k < p.ids.length; k++) {
    const b = p.base[p.ids[k] as number] as Vec3;
    P.set(b.x, y, b.z);
    M.compose(P, UNIT, S);
    p.mesh.setMatrixAt(k, M);
  }
  p.mesh.instanceMatrix.needsUpdate = true;
}

/** Forces both pickup buffers to be rewritten on the next update (after a refit). */
export function markPickupsDirty(props: Props): void {
  props.treats.ref = null;
  props.powerUps.ref = null;
}

/**
 * Treats are rewritten only when the eaten set or the treat scale changes; pumpkins every frame (pulse).
 * Base heights scale with the pickup scale so the pickups stay on the ground at any size.
 */
export function updatePickups(
  props: Props, treatsEaten: readonly boolean[], treatsLeft: number, powerUpsTaken: readonly boolean[],
  tick: number, reduceMotion: boolean, treatScale = 1, powerUpScale = 1,
): void {
  const changed = refresh(props.treats, treatsEaten, treatsLeft, visibleTreatIndices);
  if (changed || props.treats.scale !== treatScale) {
    props.treats.scale = treatScale;
    writePickups(props.treats, TREAT_Y * treatScale, treatScale);
  }
  const taken = powerUpsTaken.reduce((n, t) => n + (t ? 1 : 0), 0);
  refresh(props.powerUps, powerUpsTaken, taken, visiblePowerUpIndices);
  props.powerUps.scale = powerUpScale;
  writePickups(props.powerUps, PUMPKIN_Y * powerUpScale, powerUpScale * powerUpPulseScale(tick, reduceMotion));
}

export type View = { pose: CameraPose; canvas: CanvasSize };

export function updateBats(
  props: Props, seed: number, tick: number, extent: Extent, reduceMotion: boolean,
  view: View | null, actors: readonly Vec3[],
): void {
  const n = batCount(reduceMotion);
  props.bats.count = n;
  for (let i = 0; i < n; i++) {
    const b = batAt(seed, i, tick, extent);
    const clear = view === null || batAvoidsActors(view.pose, view.canvas, b, actors, ACTOR_RADIUS_PX);
    const s = clear ? 1 : 0;
    E.set(0, b.yaw, 0.5 * Math.sin(tick / 4 + i));
    Q.setFromEuler(E);
    P.set(b.x, b.y, b.z);
    S.set(s, s, s);
    M.compose(P, Q, S);
    props.bats.setMatrixAt(i, M);
  }
  props.bats.instanceMatrix.needsUpdate = true;
}
