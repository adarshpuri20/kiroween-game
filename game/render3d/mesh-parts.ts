// Geometry helpers that need Three.js classes but no GL context.
// Merges primitives into one BufferGeometry so a model costs one draw call per material.
import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  ConeGeometry,
  CylinderGeometry,
  Matrix4,
  SphereGeometry,
} from "three";
import type { Part } from "./actors";
import type { RibbonGeometry } from "./streets";

/** Float64 ribbon buffers (centreline precision) become Float32 GPU buffers here. */
export function ribbonToGeometry(r: RibbonGeometry): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(Float32Array.from(r.positions), 3));
  g.setIndex(new BufferAttribute(r.indices, 1));
  g.computeVertexNormals();
  return g;
}

/** Concatenates indexed geometries (position, normal, index) into one. */
export function mergeGeometries(list: readonly BufferGeometry[]): BufferGeometry {
  let verts = 0;
  let idx = 0;
  for (const g of list) {
    verts += g.getAttribute("position").count;
    idx += g.getIndex()?.count ?? 0;
  }
  const pos = new Float32Array(verts * 3);
  const nor = new Float32Array(verts * 3);
  const ind = new Uint32Array(idx);
  let v = 0;
  let i = 0;
  for (const g of list) {
    const p = g.getAttribute("position");
    const n = g.getAttribute("normal");
    for (let k = 0; k < p.count; k++) {
      pos.set([p.getX(k), p.getY(k), p.getZ(k)], (v + k) * 3);
      nor.set([n.getX(k), n.getY(k), n.getZ(k)], (v + k) * 3);
    }
    const index = g.getIndex();
    if (index) for (let k = 0; k < index.count; k++) ind[i++] = index.getX(k) + v;
    v += p.count;
  }
  const out = new BufferGeometry();
  out.setAttribute("position", new BufferAttribute(pos, 3));
  out.setAttribute("normal", new BufferAttribute(nor, 3));
  out.setIndex(new BufferAttribute(ind, 1));
  return out;
}

/** One primitive for a part, centred at the part position, rotated about z, scaled by `scale`. */
export function partGeometry(part: Part, scale: number): BufferGeometry {
  const [sx, sy, sz] = part.size;
  let g: BufferGeometry;
  if (part.shape === "box") g = new BoxGeometry(sx, sy, sz);
  else if (part.shape === "sphere") g = new SphereGeometry(0.5, 10, 8).scale(sx, sy, sz);
  else if (part.shape === "cone") g = new ConeGeometry(0.5, 1, 8).scale(sx, sy, sz);
  else g = new CylinderGeometry(0.5, 0.5, 1, 8).scale(sx, sy, sz);
  if (part.rotZ) g.rotateZ(part.rotZ);
  g.translate(part.pos[0], part.pos[1], part.pos[2]);
  g.applyMatrix4(new Matrix4().makeScale(scale, scale, scale));
  return g;
}

/** Merged geometry of the parts accepted by `pick`. Null when none match. */
export function mergeParts(
  parts: readonly Part[],
  scale: number,
  pick: (p: Part) => boolean,
): BufferGeometry | null {
  const list = parts.filter(pick).map((p) => partGeometry(p, scale));
  return list.length === 0 ? null : mergeGeometries(list);
}
