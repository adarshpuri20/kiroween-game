/**
 * Merlon placement for the parapet roof (visual-gothic-tracking task 5.2; split out of roof-gothic.ts by the
 * roof-trim speed-up). Pure and deterministic. Whether a merlon fits does not depend on the wall height, so the
 * trim search (which draws a ring at up to seven levels) tests each merlon once per ring, spacing and `inside`.
 */
import { pointInRing } from "./ring";
import type { Point, Ring } from "./ring";

/** Merlon size along the edge, end margin and coping width (m); fixed constants from roof-gothic.ts. */
export type MerlonShape = { len: number; endMargin: number; copingW: number };
export type Merlon = { cx: number; cy: number };

type MerlonSet = { inside: ((p: Point) => boolean) | undefined; bySpacing: Map<number, Merlon[][]> };
const memo = new WeakMap<Ring, MerlonSet>();

/** The merlon centres that fit on edge `k` (from `ring[k]` to the next vertex) of a ccw ring. */
export function merlonsOnEdge(
  ring: Ring, k: number, spacing: number, inside: ((p: Point) => boolean) | undefined, shape: MerlonShape,
): Merlon[] {
  let set = memo.get(ring);
  if (!set || set.inside !== inside) {
    set = { inside, bySpacing: new Map() };
    memo.set(ring, set);
  }
  let edges = set.bySpacing.get(spacing);
  if (!edges) {
    edges = new Array<Merlon[]>(ring.length);
    set.bySpacing.set(spacing, edges);
  }
  let out = edges[k];
  if (!out) {
    out = computeMerlons(ring, k, spacing, inside, shape);
    edges[k] = out;
  }
  return out;
}

function computeMerlons(
  ring: Ring, k: number, spacing: number, inside: ((p: Point) => boolean) | undefined, shape: MerlonShape,
): Merlon[] {
  const out: Merlon[] = [];
  const p = ring[k] as Point;
  const q = ring[(k + 1) % ring.length] as Point;
  const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
  if (len < 1e-6) return out;
  const dx = (q[0] - p[0]) / len;
  const dy = (q[1] - p[1]) / len;
  const nx = -dy;
  const ny = dx;
  const w = shape.copingW;
  const hl = shape.len / 2;
  for (let s = shape.endMargin + hl; s + hl <= len - shape.endMargin + 1e-9; s += spacing) {
    const cx = p[0] + dx * s + nx * w * 0.5;
    const cy = p[1] + dy * s + ny * w * 0.5;
    const corners: Point[] = [
      [p[0] + dx * (s - hl), p[1] + dy * (s - hl)],
      [p[0] + dx * (s + hl), p[1] + dy * (s + hl)],
      [cx + dx * hl + nx * w * 0.5, cy + dy * hl + ny * w * 0.5],
      [cx - dx * hl + nx * w * 0.5, cy - dy * hl + ny * w * 0.5],
    ];
    const fits = corners.every((c, i) => pointInRing(i < 2 ? [c[0] + nx * 0.02, c[1] + ny * 0.02] : c, ring))
      && (inside === undefined || corners.every((c) => inside(c)));
    if (fits) out.push({ cx, cy });
  }
  return out;
}
