/**
 * Deck mesh (visual-city-shape task 9.2, Requirements 6.2, 6.3, 6.4, 7.1, 12.1).
 *
 * One vertex-coloured mesh: the top (outline inset DECK_INSET_M at DECK_TOP_Y), a bevel down to
 * DECK_BEVEL_Y, a side wall down to DECK_BOTTOM_Y with a stone-to-soil gradient, and optional
 * park and plaza patches at DECK_AREA_Y. Pure and deterministic; no randomness, no GL context.
 * Input rings are [x, z] in Scene_Space metres. Vertices are ordered top first, so a caller can
 * overwrite the baked colour of the first `topVertexCount` vertices and keep the rest.
 */
import { Color, ShapeUtils, Vector2 } from "three";
import { GREEN, PLAZA, SLAB_SOIL, SLAB_STONE, SLAB_TOP } from "./palette";
import { signedArea, type Point, type Ring } from "./ring";

export const DECK_TOP_Y = -0.06;
export const DECK_BEVEL_Y = -0.86;
export const DECK_BOTTOM_Y = -4.06;
export const DECK_INSET_M = 0.8;
export const DECK_AREA_Y = -0.04;
/** Largest miter stretch at a sharp outline corner. */
const MITER_LIMIT = 2.5;

export type DeckBuffers = {
  positions: Float32Array;
  normals: Float32Array;
  colors: Float32Array;
  indices: Uint32Array;
  /** The first this many vertices are the top surface. */
  topVertexCount: number;
};

class Builder {
  readonly pos: number[] = [];
  readonly nor: number[] = [];
  readonly col: number[] = [];
  readonly idx: number[] = [];
  get count(): number {
    return this.pos.length / 3;
  }
  vertex(x: number, y: number, z: number, n: readonly [number, number, number], c: Color): number {
    this.pos.push(x, y, z);
    this.nor.push(n[0], n[1], n[2]);
    this.col.push(c.r, c.g, c.b);
    return this.count - 1;
  }
}

/** Unit outward normal and miter offset of each vertex of a ring wound so that the interior is on the left. */
export function vertexFrames(ring: readonly Point[]): { n: Point; miter: number }[] {
  const len = ring.length;
  const edgeNormal = (i: number): Point => {
    const a = ring[i] as Point;
    const b = ring[(i + 1) % len] as Point;
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const l = Math.hypot(dx, dz) || 1;
    return [dz / l, -dx / l]; // right of the direction = outward for an interior-on-left ring
  };
  return ring.map((_, i) => {
    const p = edgeNormal((i + len - 1) % len);
    const q = edgeNormal(i);
    const sx = p[0] + q[0];
    const sz = p[1] + q[1];
    const l = Math.hypot(sx, sz) || 1;
    const n: Point = [sx / l, sz / l];
    const cos = Math.max(n[0] * q[0] + n[1] * q[1], 1 / MITER_LIMIT);
    return { n, miter: 1 / cos };
  });
}

/** Triangles of `ring` at height `y`, facing up. Appends to `b`. */
function fillArea(b: Builder, ring: Ring, y: number, colour: Color): void {
  if (ring.length < 3) return;
  const tris = ShapeUtils.triangulateShape(
    ring.map((p) => new Vector2(p[0], p[1])),
    [],
  );
  const base = b.count;
  for (const p of ring) b.vertex(p[0], y, p[1], [0, 1, 0], colour);
  for (const t of tris) {
    const [i, j, k] = t as [number, number, number];
    const a = ring[i] as Point;
    const q = ring[j] as Point;
    const c = ring[k] as Point;
    // y component of (q - a) x (c - a) in 3D is -(2D cross of x, z); we want it positive.
    const cross2 = (q[0] - a[0]) * (c[1] - a[1]) - (q[1] - a[1]) * (c[0] - a[0]);
    if (cross2 < 0) b.idx.push(base + i, base + j, base + k);
    else b.idx.push(base + i, base + k, base + j);
  }
}

/** Connects two equally long rings with a quad strip, facing outward (ring order: interior on the left). */
function strip(b: Builder, upper: readonly number[], lower: readonly number[]): void {
  const n = upper.length;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const u0 = upper[i] as number;
    const u1 = upper[j] as number;
    const l0 = lower[i] as number;
    const l1 = lower[j] as number;
    b.idx.push(u0, l0, u1, u1, l0, l1);
  }
}

/**
 * Deck for `outline` (any winding, at least 3 vertices). Returns empty buffers for a smaller ring.
 * `green` and `plaza` rings are drawn flat at DECK_AREA_Y.
 */
export function buildDeck(outline: Ring, green: readonly Ring[] = [], plaza: readonly Ring[] = []): DeckBuffers {
  const b = new Builder();
  if (outline.length < 3) {
    return { positions: new Float32Array(0), normals: new Float32Array(0), colors: new Float32Array(0), indices: new Uint32Array(0), topVertexCount: 0 };
  }
  // Interior on the left in the (x, z) plane means positive shoelace area.
  const ring: Point[] = signedArea(outline) < 0 ? [...outline].reverse() : [...outline];
  const frames = vertexFrames(ring);
  const top = new Color(SLAB_TOP);
  const stone = new Color(SLAB_STONE);
  const soil = new Color(SLAB_SOIL);

  const inset: Point[] = ring.map((p, i) => {
    const f = frames[i] as { n: Point; miter: number };
    const d = DECK_INSET_M * f.miter;
    return [p[0] - f.n[0] * d, p[1] - f.n[1] * d];
  });
  fillArea(b, inset, DECK_TOP_Y, top);
  const topVertexCount = b.count;

  // Bevel: the inset ring at the top height down to the outline at the bevel height.
  const bevelUp: number[] = [];
  const bevelLow: number[] = [];
  const s = Math.SQRT1_2;
  ring.forEach((p, i) => {
    const f = frames[i] as { n: Point; miter: number };
    const q = inset[i] as Point;
    bevelUp.push(b.vertex(q[0], DECK_TOP_Y, q[1], [f.n[0] * s, s, f.n[1] * s], top));
    bevelLow.push(b.vertex(p[0], DECK_BEVEL_Y, p[1], [f.n[0] * s, s, f.n[1] * s], stone));
  });
  strip(b, bevelUp, bevelLow);

  // Side wall from the outline down to the bottom.
  const sideUp: number[] = [];
  const sideLow: number[] = [];
  ring.forEach((p, i) => {
    const f = frames[i] as { n: Point; miter: number };
    sideUp.push(b.vertex(p[0], DECK_BEVEL_Y, p[1], [f.n[0], 0, f.n[1]], stone));
    sideLow.push(b.vertex(p[0], DECK_BOTTOM_Y, p[1], [f.n[0], 0, f.n[1]], soil));
  });
  strip(b, sideUp, sideLow);

  const g = new Color(GREEN);
  const pl = new Color(PLAZA);
  for (const r of green) fillArea(b, r, DECK_AREA_Y, g);
  for (const r of plaza) fillArea(b, r, DECK_AREA_Y, pl);

  return {
    positions: Float32Array.from(b.pos),
    normals: Float32Array.from(b.nor),
    colors: Float32Array.from(b.col),
    indices: Uint32Array.from(b.idx),
    topVertexCount,
  };
}
