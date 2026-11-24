// Unit tests for mergeJunctions. Validates: Requirements 6.3, 6.5
import { describe, expect, it } from 'vitest';
import type { GCorridor, Graph, Pt, Vertex } from '../../maze/graph-types';
import { polylineLengthMm } from '../../maze/graph-types';
import fc from 'fast-check';
import { applyClusters, findClosePairs, mergeJunctions } from '../../maze/merge';
import { CLOSE_JUNCTION_MERGE_M, DEFAULT_OPTIONS } from '../../maze/options';
import { PROP_CONFIG } from './support/prop-config';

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

// Bugfix maze-dual-carriageway-and-wraps, task 3.2. Validates: Requirements 2.3, 3.3
describe('applyClusters and the 12 m close merge', () => {
  it('keeps the global mergeDistance at 8 m and the close merge at 12 m', () => {
    expect(DEFAULT_OPTIONS.mergeDistance).toBe(8);
    expect(CLOSE_JUNCTION_MERGE_M).toBe(12);
  });

  it('clusters strictly under 12 m', () => {
    const apart = (d: number): Graph =>
      graphOf({ 1: [0, 0], 2: [d, 0] }, [{ a: 1, b: 2, pts: [[0, 0], [d, 0]] }]);
    expect(findClosePairs(apart(12), CLOSE_JUNCTION_MERGE_M)).toEqual([]);
    expect(findClosePairs(apart(11.99), CLOSE_JUNCTION_MERGE_M)).toEqual([[1, 2]]);
    expect(mergeJunctions(apart(11), 12, 'centroid').changed).toBe(true);
    expect(mergeJunctions(apart(11), 8, 'centroid').changed).toBe(false);
  });

  it('centroid mode moves the cluster to the integer-cm centroid and every end vertex with it', () => {
    const g = graphOf(
      { 1: [0, 0], 2: [10, 0], 3: [5, 9], 4: [100, 0] },
      [
        { a: 1, b: 4, pts: [[0, 0], [100, 0]] },
        { a: 3, b: 4, pts: [[5, 9], [100, 0]] },
      ],
    );
    const r = mergeJunctions(g, 12, 'centroid');
    expect(r.graph.junctions.get(1)).toEqual({ id: 1, x: 5, y: 3 });
    for (const c of r.graph.corridors) {
      expect(c.a).toBe(1);
      expect(c.vertices[0]).toEqual({ x: 5, y: 3, osm: 1 });
      expect(c.lengthMm).toBe(polylineLengthMm(c.vertices));
    }
    // 'kept' leaves the root where it was.
    const k = mergeJunctions(g, 12, 'kept');
    expect(k.graph.junctions.get(1)).toEqual({ id: 1, x: 0, y: 0 });
    expect(k.graph.corridors[0]!.vertices[0]).toEqual({ x: 0, y: 0, osm: 1 });
  });

  it('drops short self-loops and zero-length edges, keeps a loop of 12 m or more', () => {
    const short = graphOf({ 1: [0, 0] }, [{ a: 1, b: 1, pts: [[0, 0], [5.5, 0], [0, 0]] }]);
    expect(mergeJunctions(short, 12).graph.corridors).toHaveLength(0);
    const edge = graphOf({ 1: [0, 0] }, [{ a: 1, b: 1, pts: [[0, 0], [0, 0]] }]);
    const rz = applyClusters(edge, [], 0);
    expect(rz.changed).toBe(true);
    expect(rz.graph.corridors).toHaveLength(0);
    const long = graphOf({ 1: [0, 0] }, [{ a: 1, b: 1, pts: [[0, 0], [6, 0], [0, 0]] }]);
    expect(mergeJunctions(long, 12).graph.corridors).toHaveLength(1);
  });

  it("'kept' is the default and matches the old behaviour", () => {
    const g = graphOf(
      { 1: [0, 0], 2: [5, 0], 3: [50, 0] },
      [
        { a: 1, b: 2, pts: [[0, 0], [5, 0]] },
        { a: 2, b: 3, pts: [[5, 0], [50, 0]] },
      ],
    );
    expect(mergeJunctions(g, 8)).toEqual(mergeJunctions(g, 8, 'kept'));
    expect(applyClusters(g, findClosePairs(g, 8), 8000)).toEqual(mergeJunctions(g, 8));
  });

  it('property: chained synthetic clusters settle with no pair under 12 m, any junction order', () => {
    const graphArb = fc
      .uniqueArray(fc.tuple(fc.integer({ min: 1, max: 60 }), fc.integer({ min: 0, max: 40 }), fc.integer({ min: 0, max: 40 })), {
        minLength: 2,
        maxLength: 9,
        selector: (t) => t[0],
      })
      .map((ts) => ts);
    fc.assert(
      fc.property(graphArb, (ts) => {
        const corridors = ts.slice(1).map((t, i) => ({
          a: ts[i]![0],
          b: t[0],
          pts: [[ts[i]![1], ts[i]![2]], [t[1], t[2]]] as [number, number][],
        }));
        const js = Object.fromEntries(ts.map((t) => [t[0], [t[1], t[2]] as [number, number]]));
        const g = graphOf(js, corridors);
        const reversed: Graph = { ...g, junctions: new Map([...g.junctions].reverse()) };

        const settle = (start: Graph): Graph => {
          let cur = start;
          for (let i = 0; i < 100; i++) {
            const r = mergeJunctions(cur, CLOSE_JUNCTION_MERGE_M, 'centroid');
            cur = r.graph;
            if (!r.changed) return cur;
          }
          throw new Error('did not settle');
        };
        const a = settle(g);
        expect(findClosePairs(a, CLOSE_JUNCTION_MERGE_M)).toEqual([]);
        for (const c of a.corridors) {
          expect(c.lengthMm).toBeGreaterThan(0);
          expect(c.lengthMm).toBe(polylineLengthMm(c.vertices));
        }
        const b = settle(reversed);
        expect([...b.junctions.values()].sort((p, q) => p.id - q.id)).toEqual(
          [...a.junctions.values()].sort((p, q) => p.id - q.id),
        );
        expect(b.corridors).toEqual(a.corridors);
      }),
      PROP_CONFIG,
    );
  });
});
