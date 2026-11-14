// Unit tests for largestComponent. Validates: Requirements 6.8, 6.9, 6.10
import { describe, expect, it } from 'vitest';
import { largestComponent } from '../../maze/components';
import type { Graph } from '../../maze/graph-types';

function graphOf(ids: number[], cs: [number, number, number][]): Graph {
  return {
    junctions: new Map(ids.map((id) => [id, { id, x: id, y: 0 }])),
    corridors: cs.map(([a, b, lengthMm]) => ({
      a,
      b,
      lengthMm,
      vertices: [
        { x: a, y: 0, osm: a },
        { x: b, y: 0, osm: b },
      ],
    })),
  };
}

const keys = (g: Graph): number[] => [...g.junctions.keys()];

describe('largestComponent', () => {
  it('returns an empty graph for an empty graph', () => {
    const r = largestComponent({ junctions: new Map(), corridors: [] });
    expect(r.junctions.size).toBe(0);
    expect(r.corridors).toHaveLength(0);
  });

  it('keeps the component with the most Junctions', () => {
    const g = graphOf(
      [1, 2, 3, 4, 5],
      [
        [1, 2, 1000],
        [3, 4, 1],
        [4, 5, 1],
      ],
    );
    const r = largestComponent(g);
    expect(keys(r)).toEqual([3, 4, 5]);
    expect(r.corridors).toHaveLength(2);
  });

  it('breaks a Junction-count tie by greatest total Corridor length', () => {
    const g = graphOf(
      [1, 2, 3, 4],
      [
        [1, 2, 1000],
        [3, 4, 1001],
      ],
    );
    expect(keys(largestComponent(g))).toEqual([3, 4]);
  });

  it('breaks a length tie by the smallest Junction_ID', () => {
    const g = graphOf(
      [7, 8, 2, 9],
      [
        [7, 8, 500],
        [2, 9, 500],
      ],
    );
    expect(keys(largestComponent(g))).toEqual([2, 9]);
  });

  it('counts parallel Corridors and self-loops in the total length', () => {
    const g = graphOf(
      [1, 2, 3, 4],
      [
        [1, 2, 600],
        [1, 2, 600],
        [3, 4, 1000],
        [3, 3, 100],
      ],
    );
    const r = largestComponent(g);
    expect(keys(r)).toEqual([1, 2]);
    expect(r.corridors).toHaveLength(2);
  });

  it('keeps an isolated Junction when it is the only one', () => {
    const r = largestComponent(graphOf([5], []));
    expect(keys(r)).toEqual([5]);
  });

  it('preserves Junction and Corridor order', () => {
    const g = graphOf(
      [9, 1, 5, 20],
      [
        [5, 9, 10],
        [1, 5, 10],
        [20, 20, 5],
      ],
    );
    const r = largestComponent(g);
    expect(keys(r)).toEqual([9, 1, 5]);
    expect(r.corridors.map((c) => [c.a, c.b])).toEqual([
      [5, 9],
      [1, 5],
    ]);
  });
});
