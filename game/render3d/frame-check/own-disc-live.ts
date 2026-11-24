// Live own-disc masks for the frame-check hook (task 13.1): reads each actor's disc and pool from the scene's ground-disc
// mesh and projects them with the camera that drew the ID frame. Development-only.
import { Matrix4, Vector3 } from "three";
import type { PerspectiveCamera } from "three";
import { DISC_Y, POOL_PEAK_ALPHA } from "../ground-discs";
import type { GroundDiscs } from "../ground-discs";
import { ownDiscMask } from "./own-disc-mask";
import type { OwnDiscMask, PoolCircle } from "./own-disc-mask";

const MAT = new Matrix4();
const V = new Vector3();

export function circleAt(discs: GroundDiscs, index: number): { x: number; z: number; r: number } {
  discs.mesh.getMatrixAt(index, MAT);
  const e = MAT.elements;
  return { x: e[12]!, z: e[14]!, r: Math.hypot(e[0]!, e[1]!, e[2]!) };
}

/** One mask per actor in ACTOR_CLASSES order (Woody, Wolfy, Drac, Mummie, Franky), for a `width` x `height` ID frame. */
export function liveOwnDiscMasks(discs: GroundDiscs, camera: PerspectiveCamera, width: number, height: number, count = 5): OwnDiscMask[] {
  camera.updateMatrixWorld(true);
  const project = (x: number, y: number, z: number): [number, number] | null => {
    V.set(x, y, z).project(camera);
    if (V.z > 1 || V.z < -1) return null;
    return [(V.x * 0.5 + 0.5) * width, (V.y * 0.5 + 0.5) * height];
  };
  const out: OwnDiscMask[] = [];
  for (let k = 0; k < count; k++) {
    const disc = circleAt(discs, discs.base + k);
    const at = discs.base + discs.capacity + k;
    const pool: PoolCircle = { ...circleAt(discs, at), inner: discs.pool.getX(at), intensity: discs.pool.getY(at) };
    out.push(ownDiscMask(disc, pool, DISC_Y, POOL_PEAK_ALPHA, project));
  }
  return out;
}
