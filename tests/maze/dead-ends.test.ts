// Unit tests for removeDeadEnds. Validates: Requirements 6.1, 6.2
import { describe, expect, it } from 'vitest';
import { removeDeadEnds } from '../../maze/dead-ends';
import type { GCorridor, Graph } from '../../maze/graph-types';

function graphOf(ids: number[], corridors: [number, number, number][]): Graph {
  const junctions = new Map(ids.map((id) => [id, { id, x: id, y: 0 }]));
  const cs: GCorridor[] = corridors.map(([a, b, lengthMm]) => ({
    a,
    b,
    lengthMm,
    vertices: [
      { x: a, y: 0, osm: a },
      { x: b, y: 0, osm: b },
    ],
  }));
  return { junctions, corridors: cs };
}

/** Junction 1 has Degree 3: spur to 2 (given length) and two long arms to 3 and 4 that join at 5-6 ring. */
function withSpur(spurMm: number): Graph {
  return graphOf(
    [1, 2, 3, 4],
    [
      [1, 2, spurMm],
      [1, 3, 100000],
      [1, 4, 100000],
      [3, 4, 100000],
    ],
  );
}

describe('removeDeadEnds', () => {
  it('keeps a spur whose length equals the threshold exactly (40 m = 40000 mm)', () => {
    const g = withSpur(40000);
    const r = removeDeadEnds(g, 40);
    expect(r.changed).toBe(false);
    expect(r.graph.corridors).toHaveLength(4);
    expect(r.graph.junctions.has(2)).toBe(true);
  });

  it('removes a spur one millimetre below the threshold', () => {
    const r = removeDeadEnds(withSpur(39999), 40);
    expect(r.changed).toBe(true);
    expect(r.graph.junctions.has(2)).toBe(false);
    expect(r.graph.junctions.has(1)).toBe(true);
    expect(r.graph.corridors).toHaveLength(3);
  });

  it('removes a multi-Corridor walk through Degree-2 Junctions when the total is below threshold', () => {
    const g = graphOf(
      [1, 2, 3, 4, 5],
      [
        [1, 5, 20000],
        [5, 2, 19999],
        [1, 3, 100000],
        [1, 4, 100000],
        [3, 4, 100000],
      ],
    );
    const r = removeDeadEnds(g, 40);
    expect(r.changed).toBe(true);
    expect([...r.graph.junctions.keys()].sort()).toEqual([1, 3, 4]);
    expect(r.graph.corridors).toHaveLength(3);
  });

  it('keeps a multi-Corridor walk whose total equals the threshold', () => {
    const g = graphOf(
      [1, 2, 3, 4, 5],
      [
        [1, 5, 20000],
        [5, 2, 20000],
        [1, 3, 100000],
        [1, 4, 100000],
        [3, 4, 100000],
      ],
    );
    const r = removeDeadEnds(g, 40);
    expect(r.changed).toBe(false);
    expect(r.graph.junctions.size).toBe(5);
  });

  it('leaves an isolated short path alone', () => {
    const g = graphOf([10, 11], [[10, 11, 5000]]);
    const r = removeDeadEnds(g, 40);
    expect(r.changed).toBe(false);
    expect(r.graph.corridors).toHaveLength(1);
  });

  it('does not mutate its input', () => {
    const g = withSpur(1000);
    const copy = structuredClone(g);
    removeDeadEnds(g, 40);
    expect(g).toEqual(copy);
  });

  it('uses the given threshold in metres', () => {
    const g = withSpur(10000);
    expect(removeDeadEnds(g, 10).changed).toBe(false);
    expect(removeDeadEnds(g, 10.001).changed).toBe(true);
  });
});
