// Parts -> merged BufferGeometry per Form. No GL context needed.
// Every primitive is round or bevelled with smooth unit normals, so the outline hull has no cracks.
// body: toon material (vertex colours + aRig). glow: bloom parts. hull: outlined parts, for the outline.
import {
  BufferAttribute,
  BufferGeometry,
  CapsuleGeometry,
  Color,
  Euler,
  LatheGeometry,
  Matrix4,
  Quaternion,
  SphereGeometry,
  Vector2,
  Vector3,
} from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { limbKind } from "./joints";
import type { CharForm, CharPart } from "./parts";
import { gradientColour } from "./value-gradient";

export type FormGeometry = {
  body: BufferGeometry | null;
  /** Bloom parts (eyes, spark). Null when the Form has none. */
  glow: BufferGeometry | null;
  /** Merged outlined parts. Null when every part has `outline: false`. */
  hull: BufferGeometry | null;
};

/** RoundedBox corner radius as a fraction of the smallest side. */
export const ROUNDED_BOX_RADIUS = 0.15;
const CAP_SEGMENTS = 4;

function primitive(p: CharPart): BufferGeometry {
  const [sx, sy, sz] = p.size;
  const radial = Math.max(3, Math.round(p.radial));
  switch (p.shape) {
    case "capsule": {
      const r = sx / 2;
      const g = new CapsuleGeometry(r, Math.max(0, sy - sx), CAP_SEGMENTS, radial);
      return g.scale(1, 1, r > 0 ? sz / sx : 1);
    }
    case "sphere":
      return new SphereGeometry(0.5, radial, 8).scale(sx, sy, sz);
    case "roundedBox":
      return new RoundedBoxGeometry(sx, sy, sz, p.bevelSegments ?? 3, ROUNDED_BOX_RADIUS * Math.min(sx, sy, sz));
    case "lathe": {
      const pts = (p.lathe ?? []).map(([r, y]) => new Vector2(r, y));
      return new LatheGeometry(pts, radial).scale(sx, sy, sz);
    }
  }
}

/** Replaces any zero or non-finite normal and renormalises, so every normal is unit length. */
function normaliseNormals(g: BufferGeometry): void {
  const n = g.getAttribute("normal");
  const v = new Vector3();
  for (let i = 0; i < n.count; i++) {
    v.fromBufferAttribute(n, i);
    if (!(v.lengthSq() > 1e-12) || !Number.isFinite(v.lengthSq())) v.set(0, 1, 0);
    else v.normalize();
    n.setXYZ(i, v.x, v.y, v.z);
  }
}

function buildPart(p: CharPart): BufferGeometry {
  const g = primitive(p);
  const e = new Euler(p.rot?.[0] ?? 0, p.rot?.[1] ?? 0, p.rot?.[2] ?? 0);
  g.applyMatrix4(new Matrix4().compose(new Vector3(...p.pos), new Quaternion().setFromEuler(e), new Vector3(1, 1, 1)));
  normaliseNormals(g);
  g.deleteAttribute("uv");
  if (!g.getIndex()) {
    // RoundedBoxGeometry may be non-indexed; the merge needs every part indexed.
    const n = g.getAttribute("position").count;
    g.setIndex(Array.from({ length: n }, (_, i) => i));
  }
  const count = g.getAttribute("position").count;
  const c = new Color(p.colour); // sRGB hex -> linear working colour
  const colour = new Float32Array(count * 3);
  const rig = new Float32Array(count * 4);
  const limbData = new Float32Array(count * 4);
  const limb = p.rig?.limb;
  const kind = limb ? limbKind(limb.slot, limb.segment) : (p.rig?.kind ?? 0);
  const [px, py] = p.rig?.pivot ?? [0, 0];
  const lat = limb?.lat ?? 0;
  for (let i = 0; i < count; i++) {
    colour.set([c.r, c.g, c.b], i * 3);
    rig.set([kind, px, py, lat], i * 4);
    if (limb) limbData.set([limb.knee[0], limb.knee[1], limb.ankle[0], limb.ankle[1]], i * 4);
  }
  g.setAttribute("color", new BufferAttribute(colour, 3));
  g.setAttribute("aRig", new BufferAttribute(rig, 4));
  g.setAttribute("aLimb", new BufferAttribute(limbData, 4));
  return g;
}

function merge(list: BufferGeometry[], keepColour: boolean): BufferGeometry | null {
  if (list.length === 0) return null;
  if (!keepColour) for (const g of list) g.deleteAttribute("color");
  const out = mergeGeometries(list, false);
  if (!out) throw new Error("character parts could not be merged");
  const index = out.getIndex();
  if (index) out.addGroup(0, index.count, 0); // one draw group per merged geometry
  for (const g of list) g.dispose();
  return out;
}

/** Largest y of a list of geometries (0 when empty). */
function maxY(list: BufferGeometry[]): number {
  let m = 0;
  for (const g of list) {
    const pos = g.getAttribute("position");
    for (let i = 0; i < pos.count; i++) m = Math.max(m, pos.getY(i));
  }
  return m;
}

/** Applies the Vertex_Colour_Gradient in place, using t = y / heightM. */
function applyGradient(g: BufferGeometry, heightM: number): void {
  const pos = g.getAttribute("position");
  const col = g.getAttribute("color");
  for (let i = 0; i < pos.count; i++) {
    const [r, gr, b] = gradientColour([col.getX(i), col.getY(i), col.getZ(i)], pos.getY(i) / heightM);
    col.setXYZ(i, r, gr, b);
  }
}

/**
 * Merges the parts of one Form into body, glow and hull geometries. Body vertex colours get the
 * value gradient by normalised height y / heightM (default: the Form's own top). Glow parts keep full colour.
 */
export function buildForm(form: CharForm, heightM?: number): FormGeometry {
  const body: BufferGeometry[] = [];
  const glow: BufferGeometry[] = [];
  const hull: BufferGeometry[] = [];
  for (const p of form) {
    const target = p.bloom ? glow : body;
    target.push(buildPart(p));
    if (p.outline) hull.push(buildPart(p));
  }
  const h = heightM !== undefined && heightM > 0 ? heightM : maxY([...body, ...glow]);
  if (h > 0) for (const g of body) applyGradient(g, h);
  return { body: merge(body, true), glow: merge(glow, true), hull: merge(hull, false) };
}

/** Triangle count of a geometry (0 for null). */
export function triangleCount(g: BufferGeometry | null): number {
  if (!g) return 0;
  const i = g.getIndex();
  return (i ? i.count : g.getAttribute("position").count) / 3;
}
