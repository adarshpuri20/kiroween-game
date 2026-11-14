// Ground discs: one instanced flat circle under each actor, drawn after buildings with depth testing off so a
// disc always shows even when a building hides part of the actor. Unlit, so fog and lights never dim it.
// writeDisc writes into existing buffers only (no per-frame allocation once a colour has been seen).
import { CircleGeometry, Color, InstancedMesh, Matrix4, MeshBasicMaterial, Quaternion, Vector3 } from "three";
import { DISC_RENDER_ORDER } from "./readability";

export const DISC_Y = 0.08;
export const DISC_SEGMENTS = 24;

const M = new Matrix4();
const P = new Vector3();
const S = new Vector3();
const C = new Color();
// CircleGeometry lies in the XY plane; turn it flat onto the ground.
const FLAT = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2);

export type GroundDiscs = { mesh: InstancedMesh; colours: (string | null)[] };

export function createGroundDiscs(capacity: number): GroundDiscs {
  const geometry = new CircleGeometry(1, DISC_SEGMENTS);
  const material = new MeshBasicMaterial({
    color: "#ffffff", depthTest: false, depthWrite: false, fog: false, transparent: false,
  });
  const mesh = new InstancedMesh(geometry, material, Math.max(capacity, 1));
  mesh.name = "groundDiscs";
  mesh.renderOrder = DISC_RENDER_ORDER;
  mesh.frustumCulled = false;
  mesh.count = capacity;
  const colours: (string | null)[] = [];
  for (let i = 0; i < capacity; i++) {
    colours.push(null);
    M.makeScale(0, 0, 0);
    mesh.setMatrixAt(i, M);
    mesh.setColorAt(i, C.set("#ffffff"));
  }
  return { mesh, colours };
}

/** Places disc `index` at Scene_Space (x, z) with the given diameter in metres and colour. */
export function writeDisc(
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

export function disposeGroundDiscs(discs: GroundDiscs): void {
  discs.mesh.geometry.dispose();
  (discs.mesh.material as MeshBasicMaterial).dispose();
  discs.mesh.dispose();
}
