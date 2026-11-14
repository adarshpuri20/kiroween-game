// Corridor orientation and Corridor_ID derivation (Requirements 5.11 to 5.15).
// Pure: never mutates its input, no randomness, output independent of input order.

import type { Corridor } from './types';
import type { GCorridor, Vertex } from './graph-types';

/** Compare vertex lists by x then y pair by pair; a prefix comes first. */
function compareVertices(p: readonly Vertex[], q: readonly Vertex[]): number {
  const n = Math.min(p.length, q.length);
  for (let i = 0; i < n; i++) {
    const u = p[i]!;
    const v = q[i]!;
    if (u.x !== v.x) return u.x < v.x ? -1 : 1;
    if (u.y !== v.y) return u.y < v.y ? -1 : 1;
  }
  return p.length - q.length;
}

/** Orient low to high Junction_ID; a self-loop by first and last interior OSM ID. */
function orient(c: GCorridor): { low: number; high: number; vertices: Vertex[] } {
  const forward = c.vertices.slice();
  if (c.a < c.b) return { low: c.a, high: c.b, vertices: forward };
  const reversed = forward.slice().reverse();
  if (c.a > c.b) return { low: c.b, high: c.a, vertices: reversed };
  // Self-loop.
  const interior = forward.slice(1, -1);
  if (interior.length > 0) {
    const first = interior[0]!.osm!;
    const last = interior[interior.length - 1]!.osm!;
    if (first !== last) {
      return { low: c.a, high: c.b, vertices: first < last ? forward : reversed };
    }
  }
  // Ambiguous by OSM ID: pick the smaller vertex list so the result is order independent.
  const keep = compareVertices(forward, reversed) <= 0 ? forward : reversed;
  return { low: c.a, high: c.b, vertices: keep };
}

type Oriented = { low: number; high: number; vertices: Vertex[]; lengthMm: number; base: string };

function compareUtf16(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * Orient every Corridor and assign unique Corridor_IDs.
 * Returns Corridors (length in metres = lengthMm / 1000, polyline as [x, y] pairs)
 * sorted by Corridor_ID in UTF-16 code unit order.
 */
export function assignCorridorIds(corridors: readonly GCorridor[]): Corridor[] {
  const groups = new Map<string, Oriented[]>();
  for (const c of corridors) {
    const o = orient(c);
    const interior = o.vertices.slice(1, -1);
    const base =
      interior.length > 0
        ? `${o.low}-${o.high}-${interior[0]!.osm}`
        : `${o.low}-${o.high}`;
    const item: Oriented = { ...o, lengthMm: c.lengthMm, base };
    const list = groups.get(base);
    if (list) list.push(item);
    else groups.set(base, [item]);
  }

  const out: Corridor[] = [];
  for (const [base, list] of groups) {
    list.sort((p, q) => p.lengthMm - q.lengthMm || compareVertices(p.vertices, q.vertices));
    list.forEach((o, i) => {
      out.push({
        id: i === 0 ? base : `${base}~${i + 1}`,
        from: o.low,
        to: o.high,
        length: o.lengthMm / 1000,
        polyline: o.vertices.map((v): [number, number] => [v.x, v.y]),
      });
    });
  }
  out.sort((p, q) => compareUtf16(p.id, q.id));
  return out;
}
