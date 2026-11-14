// Geometry helpers that need Three.js classes but no GL context.
import { BufferAttribute, BufferGeometry } from "three";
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
