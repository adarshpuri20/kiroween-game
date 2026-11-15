/**
 * Mist ring (visual-city-shape task 9.2, Requirements 7.1, 7.5).
 *
 * A strip from the slab outline outward by MIST_WIDTH_M at MIST_Y. Vertex alpha fades from
 * MIST_ALPHA_INNER at the outline to 0 at the outer edge. Pure; the caller supplies the colour
 * and a transparent, depth-write-off material. Input ring is [x, z] in Scene_Space metres.
 */
import { Color } from "three";
import { signedArea, type Point, type Ring } from "./ring";
import { vertexFrames } from "./slab-mesh";

export const MIST_WIDTH_M = 40;
export const MIST_Y = -3.5;
export const MIST_ALPHA_INNER = 0.6;

export type MistBuffers = {
  positions: Float32Array;
  /** RGBA per vertex (4 components). */
  colors: Float32Array;
  indices: Uint32Array;
};

export function buildMist(outline: Ring, colour: string): MistBuffers {
  const empty = { positions: new Float32Array(0), colors: new Float32Array(0), indices: new Uint32Array(0) };
  if (outline.length < 3) return empty;
  const ring: Point[] = signedArea(outline) < 0 ? [...outline].reverse() : [...outline];
  const n = ring.length;
  const c = new Color(colour);
  const pos: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const frames = vertexFrames(ring);
  for (let i = 0; i < n; i++) {
    const p = ring[i] as Point;
    const { n: nv, miter } = frames[i] as { n: Point; miter: number };
    pos.push(p[0], MIST_Y, p[1]);
    col.push(c.r, c.g, c.b, MIST_ALPHA_INNER);
    pos.push(p[0] + nv[0] * MIST_WIDTH_M * miter, MIST_Y, p[1] + nv[1] * MIST_WIDTH_M * miter);
    col.push(c.r, c.g, c.b, 0);
  }
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    idx.push(2 * i, 2 * i + 1, 2 * j, 2 * j, 2 * i + 1, 2 * j + 1);
  }
  return { positions: Float32Array.from(pos), colors: Float32Array.from(col), indices: Uint32Array.from(idx) };
}
