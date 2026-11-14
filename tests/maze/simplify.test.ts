// Unit tests for simplify. Validates: Requirements 6.1, 6.3, 6.6, 6.7
import { describe, expect, it } from 'vitest';
import type { GCorridor, Graph, Pt, Vertex } from '../../maze/graph-types';
import { junctionDegrees, polylineLengthMm } from '../../maze/graph-types';
import { DEFAULT_OPTIONS } from '../../maze/options';
import { simplify } from '../../maze/simplify';

function graphOf(js: Record<number, [number, number]>, cs: { a: number; b: number; pts: [number, number][] }[]): Graph {
  const junctions = new Map(Object.entries(js).map(([k, [x, y]]) => [Number(k), { id: Number(k), x, y }]));
  const corridors: GCorridor[] = cs.map(({ a, b, pts }) => {
    const vertices: Vertex[] = pts.map(([x, y]) => ({ x, y }));
    vertices[0] = { ...vertices[0]!, osm: a };
    vertices[vertices.length - 1] = { ...vertices[vertices.length - 1]!, osm: b };
    return { a, b, vertices, lengthMm: polylineLengthMm(vertices as Pt[]) };
  });
  return { junctions, corridors };
}

/** Square 1-2-3-4 with diagonal 1-3 and a 10 m spur 5-1. */
function example(): Graph {
  return graphOf(
    { 1: [0, 0], 2: [100, 0], 3: [100, 100], 4: [0, 100], 5: [-10, 0] },
    [
      { a: 1, b: 2, pts: [[0, 0], [100, 0]] },
      { a: 2, b: 3, pts: [[100, 0], [100, 100]] },
      { a: 3, b: 4, pts: [[100, 100], [0, 100]] },
      { a: 4, b: 1, pts: [[0, 100], [0, 0]] },
      { a: 1, b: 3, pts: [[0, 0], [100, 100]] },
      { a: 5, b: 1, pts: [[-10, 0], [0, 0]] },
    ],
  );
}

describe('simplify', () => {
  it('removes the spur and dissolves the Degree-2 corners', () => {
    const r = simplify(example(), DEFAULT_OPTIONS);
    expect([...r.junctions.keys()].sort((a, b) => a - b)).toEqual([1, 3]);
    expect(r.corridors).toHaveLength(3);
    expect(r.corridors.map((c) => c.lengthMm).sort((a, b) => a - b)).toEqual([141421, 200000, 200000]);
  });

  it('satisfies the invariants on its result', () => {
    const r = simplify(example(), DEFAULT_OPTIONS);
    const deg = junctionDegrees(r);
    for (const d of deg.values()) expect(d).toBeGreaterThanOrEqual(3);
    for (const c of r.corridors) {
      expect(r.junctions.has(c.a)).toBe(true);
      expect(r.junctions.has(c.b)).toBe(true);
      expect(c.lengthMm).toBe(polylineLengthMm(c.vertices));
    }
  });

  it('is idempotent', () => {
    const once = simplify(example(), DEFAULT_OPTIONS);
    expect(simplify(once, DEFAULT_OPTIONS)).toEqual(once);
  });

  it('does not mutate its input', () => {
    const g = example();
    const copy = structuredClone(g);
    simplify(g, DEFAULT_OPTIONS);
    expect(g).toEqual(copy);
  });

  it('cascades: removing a spur lets a Junction dissolve in a later round', () => {
    const r = simplify(example(), { ...DEFAULT_OPTIONS, mergeDistance: 1 });
    expect(r.junctions.has(5)).toBe(false);
    expect(r.junctions.has(2)).toBe(false);
    expect(r.junctions.has(4)).toBe(false);
  });

  it('leaves a graph that is already simple unchanged', () => {
    const g = graphOf(
      { 1: [0, 0], 2: [100, 0] },
      [
        { a: 1, b: 2, pts: [[0, 0], [100, 0]] },
        { a: 1, b: 2, pts: [[0, 0], [50, 40], [100, 0]] },
        { a: 1, b: 2, pts: [[0, 0], [50, -40], [100, 0]] },
      ],
    );
    expect(simplify(g, DEFAULT_OPTIONS)).toEqual(g);
  });
});
