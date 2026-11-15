/**
 * Ear-clipping triangulation of a simple counter-clockwise ring (split out of roof.ts in visual-gothic-tracking
 * task 5.2 so roof geometry can use it without a cycle). Pure and deterministic.
 */
import type { Point } from "./ring";

function cross(o: Point, a: Point, b: Point): number {
  return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
}

function inTriangle(p: Point, a: Point, b: Point, c: Point): boolean {
  return cross(a, b, p) >= -1e-9 && cross(b, c, p) >= -1e-9 && cross(c, a, p) >= -1e-9;
}

/** Ear-clipping triangulation of a simple counter-clockwise ring. Returns triangle vertex indices (ccw). */
export function triangulateRing(points: readonly Point[]): number[] {
  const rest = points.map((_, i) => i);
  const out: number[] = [];
  const P = (i: number): Point => points[i] as Point;
  while (rest.length > 3) {
    let cut = -1;
    for (let k = 0; k < rest.length && cut < 0; k++) {
      const a = rest[(k + rest.length - 1) % rest.length] as number;
      const b = rest[k] as number;
      const c = rest[(k + 1) % rest.length] as number;
      if (cross(P(a), P(b), P(c)) <= 1e-12) continue;
      const blocked = rest.some((i) => i !== a && i !== b && i !== c && inTriangle(P(i), P(a), P(b), P(c)));
      if (!blocked) cut = k;
    }
    if (cut < 0) {
      // Degenerate input: fan the remainder so the cap still closes.
      for (let k = 1; k + 1 < rest.length; k++) out.push(rest[0] as number, rest[k] as number, rest[k + 1] as number);
      return out;
    }
    const a = rest[(cut + rest.length - 1) % rest.length] as number;
    const c = rest[(cut + 1) % rest.length] as number;
    out.push(a, rest[cut] as number, c);
    rest.splice(cut, 1);
  }
  if (rest.length === 3) out.push(rest[0] as number, rest[1] as number, rest[2] as number);
  return out;
}
