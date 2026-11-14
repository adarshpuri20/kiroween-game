// Instanced props: gaslamps (post + glow), treats, power-up pumpkins and bats.
// Update functions write into existing instance buffers only (no per-frame allocation of GPU data).
import {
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
import { bakeLampPost } from "./baked/bake-apply";
import { lampIntensity } from "./lamps";
import { AO, BLOOM, MAIN } from "./pipeline/layers";
import type { Materials } from "./materials";
import { createPickupMeshes, markPickupsDirty, updatePickups, type PickupSet } from "./pickup-meshes";
import type { SceneData } from "./scene-data";
import type { Vec3 } from "./world";

export const LAMP_POST_HEIGHT = 9;
const ACTOR_RADIUS_PX = 8;

const M = new Matrix4();
const P = new Vector3();
const S = new Vector3();
const Q = new Quaternion();
const E = new Euler();
const UNIT = new Quaternion();

export type Props = PickupSet & {
  lampPosts: InstancedMesh;
  lampGlow: InstancedMesh;
  lamps: readonly Vec3[];
  bats: InstancedMesh;
};

export { markPickupsDirty, updatePickups };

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
  bakeLampPost(lampPosts.geometry); // the material reads the baked colour (vertexColors, white material colour)
  lampPosts.layers.mask = MAIN | AO;
  lampGlow.layers.mask = MAIN | BLOOM;
  const props: Props = {
    lampPosts,
    lampGlow,
    lamps: data.lamps,
    ...createPickupMeshes(data.treats, data.powerUps, m),
    bats: instanced(batGeometry(), m.bat, BAT_COUNT, "bats"),
  };
  props.bats.count = 0;
  parent.add(
    lampPosts, lampGlow, props.treats.mesh, props.treatProxy, props.treatAoProxy, props.powerUps.mesh, props.powerUpFace, props.bats,
  );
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
