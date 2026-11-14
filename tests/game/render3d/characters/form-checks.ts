// Shared helpers for the per-Form part-list tests (visual-pipeline-characters tasks 3.4 and 3.5).
// Frame of every part list: y up, feet at y = 0, the model faces +x (the axis the rigs swing in),
// z is across the street, so the footprint is the z extent.
import type { BufferGeometry } from "three";
import { buildForm, triangleCount, type FormGeometry } from "../../../../game/render3d/characters/build-geometry";
import type { CharForm, CharPart, CharSet, FormKey } from "../../../../game/render3d/characters/parts";

export const ACTOR_TRIANGLE_CAP = 4000;
export const FORM_KEYS: readonly FormKey[] = ["active", "frightened", "den"];

const cache = new Map<CharForm, FormGeometry>();

/** Builds a Form once (cached per part list) with the gradient height of the set. */
export function builtForm(set: CharSet, key: FormKey): FormGeometry {
  const form = set[key];
  let g = cache.get(form);
  if (!g) {
    g = buildForm(form, set.heightM[key]);
    cache.set(form, g);
  }
  return g;
}

export type Box = { minX: number; maxX: number; minY: number; maxY: number; minZ: number; maxZ: number };

/** Bounding box of the body and glow geometry together. */
export function formBox(g: FormGeometry): Box {
  const box: Box = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity, minZ: Infinity, maxZ: -Infinity };
  for (const geo of [g.body, g.glow]) {
    if (!geo) continue;
    geo.computeBoundingBox();
    const b = geo.boundingBox!;
    box.minX = Math.min(box.minX, b.min.x); box.maxX = Math.max(box.maxX, b.max.x);
    box.minY = Math.min(box.minY, b.min.y); box.maxY = Math.max(box.maxY, b.max.y);
    box.minZ = Math.min(box.minZ, b.min.z); box.maxZ = Math.max(box.maxZ, b.max.z);
  }
  return box;
}

/** Triangles of body, glow and outline hull together. */
export function totalTriangles(g: FormGeometry): number {
  return triangleCount(g.body) + triangleCount(g.glow) + triangleCount(g.hull);
}

/** Largest channel of a vertex colour (the Value). */
function valueOf(col: BufferGeometry["attributes"][string], i: number): number {
  return Math.max(col.getX(i), col.getY(i), col.getZ(i));
}

/** Mean vertex-colour Value of the vertices in the upper third and in the lower third of the height. */
export function thirdsValue(geo: BufferGeometry, heightM: number): { upper: number; lower: number } {
  const pos = geo.getAttribute("position");
  const col = geo.getAttribute("color");
  let up = 0, upN = 0, lo = 0, loN = 0;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    if (y >= (2 * heightM) / 3) { up += valueOf(col, i); upN++; }
    else if (y <= heightM / 3) { lo += valueOf(col, i); loN++; }
  }
  return { upper: upN ? up / upN : 0, lower: loN ? lo / loN : 0 };
}

export function mainBody(form: CharForm): CharPart {
  const p = form.find((q) => q.name === "body");
  if (!p) throw new Error("form has no part named body");
  return p;
}

/** True when some frontCue part sits on the +x side of the Form's centre (box centre along x). */
export function hasFrontCue(form: CharForm, box: Box): boolean {
  const cx = (box.minX + box.maxX) / 2;
  return form.some((p) => p.frontCue === true && p.pos[0] > cx);
}
