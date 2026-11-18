// Boundary stub retention in dead-end removal. Validates: Requirements 27.1, 28.1, 29.3, 29.4
// The two generated properties from task 8.1 moved to dead-ends.boundary.prop.test.ts (Property 28).
import { describe, expect, it } from 'vitest';
import { removeDeadEnds } from '../../maze/dead-ends';
import type { GCorridor, Graph } from '../../maze/graph-types';
import { DEFAULT_OPTIONS } from '../../maze/options';
import { simplify } from '../../maze/simplify';

/** Junction positions are 100 m apart on a line so that no merge happens. */
function graphOf(ids: number[], corridors: [number, number, number][]): Graph {
  const junctions = new Map(ids.map((id) => [id, { id, x: id * 100, y: 0 }]));
  const cs: GCorridor[] = corridors.map(([a, b, lengthMm]) => ({
    a,
    b,
    lengthMm,
    vertices: [
      { x: a * 100, y: 0, osm: a },
      { x: b * 100, y: 0, osm: b },
    ],
  }));
  return { junctions, corridors: cs };
}

/** Triangle 1-3-4 with a stub 1-2 (boundary or interior is decided by the predicate). */
function withStub(stubMm: number): Graph {
  return graphOf(
    [1, 2, 3, 4],
    [
      [1, 2, stubMm],
      [1, 3, 100000],
      [1, 4, 100000],
      [3, 4, 100000],
    ],
  );
}

const isStubEnd = (j: { id: number }): boolean => j.id === 2;

describe('removeDeadEnds with keepStart', () => {
  it('keeps a 39.999 m boundary stub with the predicate and removes it without', () => {
    const kept = removeDeadEnds(withStub(39999), 40, isStubEnd);
    expect(kept.changed).toBe(false);
    expect(kept.graph.junctions.has(2)).toBe(true);
    expect(kept.graph.corridors).toHaveLength(4);
    const removed = removeDeadEnds(withStub(39999), 40);
    expect(removed.changed).toBe(true);
    expect(removed.graph.junctions.has(2)).toBe(false);
  });

  it('removes an interior stub of the same length with or without a predicate', () => {
    const never = (): boolean => false;
    expect(removeDeadEnds(withStub(39999), 40, never).graph.junctions.has(2)).toBe(false);
    expect(removeDeadEnds(withStub(39999), 40).graph.junctions.has(2)).toBe(false);
  });

  it('keeps a multi-corridor boundary walk whole, including its Degree-2 junctions', () => {
    const g = graphOf(
      [1, 2, 3, 4, 5],
      [
        [1, 2, 10000],
        [2, 5, 10000],
        [1, 3, 100000],
        [1, 4, 100000],
        [3, 4, 100000],
      ],
    );
    const r = removeDeadEnds(g, 40, (j) => j.id === 5);
    expect(r.changed).toBe(false);
    expect(r.graph.corridors).toHaveLength(5);
  });

  it('a boundary stub shorter than the merge distance still merges away in simplify', () => {
    // Junction 2 sits 5 m from junction 1, the stub is 5 m long.
    const g = withStub(5000);
    g.junctions.set(2, { id: 2, x: 105, y: 0 });
    g.corridors[0]!.vertices[1] = { x: 105, y: 0, osm: 2 };
    const r = simplify(g, DEFAULT_OPTIONS, isStubEnd);
    expect(r.junctions.has(2)).toBe(false);
  });

  it('keeps a long boundary stub through the whole simplify fixed point', () => {
    const r = simplify(withStub(39999), DEFAULT_OPTIONS, isStubEnd);
    expect(r.junctions.has(2)).toBe(true);
  });
});
