// Draw-call and triangle counts from the scene graph. Works without a GL context.
import { type BufferGeometry, type InstancedMesh, type Light, type Object3D } from "three";

export type SceneStats = { drawCalls: number; triangles: number };

function visibleChain(o: Object3D): boolean {
  for (let p: Object3D | null = o; p; p = p.parent) if (!p.visible) return false;
  return true;
}

function triangleCount(g: BufferGeometry): number {
  const index = g.getIndex();
  return Math.floor((index ? index.count : g.getAttribute("position").count) / 3);
}

/**
 * One draw call per visible renderable object; triangles multiplied by the instance count.
 * `layerMask` is the camera layer mask of the pass being counted (default: the main pass, MAIN = 1).
 */
export function countScene(root: Object3D, layerMask = 1): SceneStats {
  const stats: SceneStats = { drawCalls: 0, triangles: 0 };
  root.traverse((o) => {
    const r = o as Object3D & { isMesh?: boolean; isPoints?: boolean; geometry?: BufferGeometry };
    if ((!r.isMesh && !r.isPoints) || !r.geometry || !visibleChain(o)) return;
    if ((o.layers.mask & layerMask) === 0) return; // not seen by this pass's camera mask
    const instanced = (o as InstancedMesh).isInstancedMesh === true;
    const copies = instanced ? (o as InstancedMesh).count : 1;
    if (copies <= 0) return;
    stats.drawCalls += 1;
    if (r.isMesh) stats.triangles += triangleCount(r.geometry) * copies;
  });
  return stats;
}

/**
 * The shadow pass: one depth draw per visible mesh with `castShadow` whose layers match the shadow
 * camera mask (three.js tests `object.layers` against the shadow camera). Triangles are multiplied by
 * the instance count. Only counts what the pass would draw; it does not check that shadows are enabled.
 */
export function countShadow(root: Object3D, layerMask = 1): SceneStats {
  const stats: SceneStats = { drawCalls: 0, triangles: 0 };
  root.traverse((o) => {
    const r = o as Object3D & { isMesh?: boolean; geometry?: BufferGeometry };
    if (!r.isMesh || !r.geometry || !o.castShadow || !visibleChain(o)) return;
    if ((o.layers.mask & layerMask) === 0) return;
    const copies = (o as InstancedMesh).isInstancedMesh === true ? (o as InstancedMesh).count : 1;
    if (copies <= 0) return;
    stats.drawCalls += 1;
    stats.triangles += triangleCount(r.geometry) * copies;
  });
  return stats;
}

/** Number of visible lights in the graph. */
export function countLights(root: Object3D): number {
  let n = 0;
  root.traverse((o) => {
    if ((o as Light).isLight === true && visibleChain(o)) n++;
  });
  return n;
}

/** Visible renderable meshes with this name (for the wall and roof checks). */
export function countNamed(root: Object3D, name: string): number {
  let n = 0;
  root.traverse((o) => {
    if (o.name === name && visibleChain(o)) n++;
  });
  return n;
}
