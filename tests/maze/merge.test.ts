// Unit tests for mergeJunctions. Validates: Requirements 6.3, 6.5
import { describe, expect, it } from 'vitest';
import type { GCorridor, Graph, Pt, Vertex } from '../../maze/graph-types';
import { polylineLengthMm } from '../../maze/graph-types';
import { mergeJunctions } from '../../maze/merge';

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

describe('mergeJunctions', () => {
  it('merges close Junctions into the smallest ID, remaps ends and drops the resulting short self-loop', () => {
    const g = graphOf(
      { 1: [0, 0], 2: [5, 0], 3: [50, 0] },
      [
        { a: 1, b: 2, pts: [[0, 0], [5, 0]] },
        { a: 2, b: 3, pts: [[5, 0], [50, 0]] },
      ],
    );
    const r = mergeJunctions(g, 8);
    expect(r.changed).toBe(true);
    expect([...r.graph.junctions.keys()]).toEqual([1, 3]);
    expect(r.graph.corridors).toHaveLength(1);
    const c = r.graph.corridors[0]!;
    expect([c.a, c.b]).toEqual([1, 3]);
    expect(c.vertices[0]).toEqual({ x: 0, y: 0, osm: 1 });
    expect(c.lengthMm).toBe(50000);
  });

  it('cluster keeps the smallest ID even when it is listed last', () => {
    const g = graphOf(
      { 9: [0, 0], 4: [3, 0], 7: [100, 0] },
      [{ a: 9, b: 7, pts: [[0, 0], [100, 0]] }],
    );
    const r = mergeJunctions(g, 8);
    expect([...r.graph.junctions.keys()].sort((x, y) => x - y)).toEqual([4, 7]);
    expect(r.graph.junctions.get(4)).toEqual({ id: 4, x: 3, y: 0 });
    expect(r.graph.corridors[0]!.a).toBe(4);
  });

  it('merges only when strictly closer than the distance', () => {
    const apart = (d: number): Graph =>
      graphOf({ 1: [0, 0], 2: [d, 0] }, [{ a: 1, b: 2, pts: [[0, 0], [d, 0]] }]);
    expect(mergeJunctions(apart(8), 8).changed).toBe(false);
    expect(mergeJunctions(apart(7.99), 8).changed).toBe(true);
  });

  it('chains clusters transitively', () => {
    const g = graphOf(
      { 1: [0, 0], 2: [6, 0], 3: [12, 0], 4: [200, 0] },
      [{ a: 3, b: 4, pts: [[12, 0], [200, 0]] }],
    );
    const r = mergeJunctions(g, 8);
    expect([...r.graph.junctions.keys()]).toEqual([1, 4]);
    expect(r.graph.corridors[0]!.a).toBe(1);
  });

  it('drops a pre-existing self-loop shorter than the distance but keeps a longer one', () => {
    const short = graphOf({ 1: [0, 0] }, [{ a: 1, b: 1, pts: [[0, 0], [2, 0], [0, 0]] }]);
    const rs = mergeJunctions(short, 8);
    expect(rs.changed).toBe(true);
    expect(rs.graph.corridors).toHaveLength(0);
    expect(rs.graph.junctions.has(1)).toBe(true);

    const long = graphOf({ 1: [0, 0] }, [{ a: 1, b: 1, pts: [[0, 0], [20, 0], [0, 0]] }]);
    const rl = mergeJunctions(long, 8);
    expect(rl.changed).toBe(false);
    expect(rl.graph.corridors).toHaveLength(1);
  });

  it('keeps parallel Corridors that remain between distinct Junctions', () => {
    const g = graphOf(
      { 1: [0, 0], 2: [100, 0] },
      [
        { a: 1, b: 2, pts: [[0, 0], [100, 0]] },
        { a: 1, b: 2, pts: [[0, 0], [50, 30], [100, 0]] },
      ],
    );
    const r = mergeJunctions(g, 8);
    expect(r.changed).toBe(false);
    expect(r.graph.corridors).toHaveLength(2);
  });

  it('does not mutate its input', () => {
    const g = graphOf(
      { 1: [0, 0], 2: [5, 0], 3: [50, 0] },
      [{ a: 2, b: 3, pts: [[5, 0], [50, 0]] }],
    );
    const copy = structuredClone(g);
    mergeJunctions(g, 8);
    expect(g).toEqual(copy);
  });
});
