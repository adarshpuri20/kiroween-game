// Unit tests for dissolve. Validates: Requirements 6.6, 5.2, 5.6
import { describe, expect, it } from 'vitest';
import { dissolve } from '../../maze/dissolve';
import type { GCorridor, Graph, Pt, Vertex } from '../../maze/graph-types';
import { polylineLengthMm } from '../../maze/graph-types';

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

describe('dissolve', () => {
  it('joins the two Corridors at a Degree-2 Junction and recomputes the length', () => {
    const g = graphOf(
      { 1: [0, 0], 2: [3, 4], 3: [3, 14] },
      [
        { a: 1, b: 2, pts: [[0, 0], [3, 4]] },
        { a: 2, b: 3, pts: [[3, 4], [3, 14]] },
      ],
    );
    const r = dissolve(g);
    expect(r.changed).toBe(true);
    expect([...r.graph.junctions.keys()]).toEqual([1, 3]);
    expect(r.graph.corridors).toHaveLength(1);
    const c = r.graph.corridors[0]!;
    expect([c.a, c.b]).toEqual([1, 3]);
    expect(c.vertices.map((v) => [v.x, v.y])).toEqual([[0, 0], [3, 4], [3, 14]]);
    expect(c.lengthMm).toBe(15000);
  });

  it('orients the joined Corridor correctly when the inputs are stored reversed', () => {
    const g = graphOf(
      { 1: [0, 0], 2: [10, 0], 3: [10, 10] },
      [
        { a: 2, b: 1, pts: [[10, 0], [0, 0]] },
        { a: 2, b: 3, pts: [[10, 0], [10, 10]] },
      ],
    );
    const c = dissolve(g).graph.corridors[0]!;
    const ends = [c.a, c.b].sort();
    expect(ends).toEqual([1, 3]);
    const first = c.vertices[0]!;
    const last = c.vertices[c.vertices.length - 1]!;
    expect(first.osm).toBe(c.a);
    expect(last.osm).toBe(c.b);
    expect(c.vertices).toHaveLength(3);
    expect(c.lengthMm).toBe(20000);
  });

  it('dissolves a chain of Degree-2 Junctions in one pass', () => {
    const g = graphOf(
      { 1: [0, 0], 2: [10, 0], 3: [20, 0], 4: [30, 0] },
      [
        { a: 1, b: 2, pts: [[0, 0], [10, 0]] },
        { a: 2, b: 3, pts: [[10, 0], [20, 0]] },
        { a: 3, b: 4, pts: [[20, 0], [30, 0]] },
      ],
    );
    const r = dissolve(g);
    expect([...r.graph.junctions.keys()]).toEqual([1, 4]);
    expect(r.graph.corridors).toHaveLength(1);
    expect(r.graph.corridors[0]!.vertices).toHaveLength(4);
    expect(r.graph.corridors[0]!.lengthMm).toBe(30000);
  });

  it('keeps a Junction whose only Corridor is a self-loop', () => {
    const g = graphOf({ 1: [0, 0] }, [{ a: 1, b: 1, pts: [[0, 0], [10, 0], [10, 10], [0, 0]] }]);
    const r = dissolve(g);
    expect(r.changed).toBe(false);
    expect(r.graph.junctions.has(1)).toBe(true);
    expect(r.graph.corridors).toHaveLength(1);
  });

  it('turns two Degree-2 Junctions joined by two Corridors into one Junction with a self-loop', () => {
    const g = graphOf(
      { 1: [0, 0], 2: [10, 0] },
      [
        { a: 1, b: 2, pts: [[0, 0], [10, 0]] },
        { a: 1, b: 2, pts: [[0, 0], [5, 5], [10, 0]] },
      ],
    );
    const r = dissolve(g);
    expect(r.changed).toBe(true);
    expect(r.graph.junctions.size).toBe(1);
    expect(r.graph.corridors).toHaveLength(1);
    const c = r.graph.corridors[0]!;
    expect(c.a).toBe(c.b);
  });

  it('leaves Junctions of Degree 1 and 3 or more alone', () => {
    const g = graphOf(
      { 1: [0, 0], 2: [10, 0], 3: [20, 0], 4: [10, 10] },
      [
        { a: 1, b: 2, pts: [[0, 0], [10, 0]] },
        { a: 2, b: 3, pts: [[10, 0], [20, 0]] },
        { a: 2, b: 4, pts: [[10, 0], [10, 10]] },
      ],
    );
    const r = dissolve(g);
    expect(r.changed).toBe(false);
    expect(r.graph).toBe(g);
  });

  it('does not mutate its input', () => {
    const g = graphOf(
      { 1: [0, 0], 2: [3, 4], 3: [3, 14] },
      [
        { a: 1, b: 2, pts: [[0, 0], [3, 4]] },
        { a: 2, b: 3, pts: [[3, 4], [3, 14]] },
      ],
    );
    const copy = structuredClone(g);
    dissolve(g);
    expect(g).toEqual(copy);
  });
});
