// Castle and surroundings as ONE mesh (characters-feel-world task 2.8, H.6). The castle geometry and the surroundings
// geometry (a placeholder `null` until the world group builds it, and always `null` at Low) are merged so the pair
// costs exactly one main-pass draw call. MAIN layer only: no AO, shadow or bloom call. Pure: no scene, no GL.
import { Mesh, type BufferGeometry } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { MAIN } from "../pipeline/layers";
import { ACTOR_RENDER_ORDER } from "../readability";
import { createCastleMaterial, type MergeFn } from "./castle-mesh";

/** After the actors (20) and their faces (20.5): the faded castle blends over what is already drawn. */
export const CASTLE_RENDER_ORDER = ACTOR_RENDER_ORDER + 2;

/**
 * One castle mesh. `surroundings` is in the castle's local space (same attributes as the castle geometry, including the per-vertex `color` of the 2.10 palette; `paintGradient` adds it); `null`
 * means none (Low tier, or not built yet). If the merge returns null or throws, the castle is drawn alone.
 * `merge` is injectable so that fallback can be tested.
 */
export function buildCastleAndSurroundings(
  castle: BufferGeometry,
  surroundings: BufferGeometry | null,
  merge: MergeFn = (l) => mergeGeometries(l, false),
): Mesh {
  let geometry = castle;
  if (surroundings) {
    let merged: BufferGeometry | null = null;
    try {
      merged = merge([castle, surroundings]);
    } catch {
      merged = null;
    }
    if (merged) {
      castle.dispose();
      surroundings.dispose();
      geometry = merged;
    }
  }
  const mesh = new Mesh(geometry, createCastleMaterial());
  mesh.name = "castle";
  mesh.layers.mask = MAIN;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  mesh.renderOrder = CASTLE_RENDER_ORDER;
  return mesh;
}
