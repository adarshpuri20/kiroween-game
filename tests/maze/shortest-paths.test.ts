import { describe, expect, it } from 'vitest';
import { shortestPathsMm, type PathGraph } from '../../maze/shortest-paths';

function graph(ids: number[], edges: [number, number, number][]): PathGraph {
  return {
    junctions: new Map(ids.map((id) => [id, {}])),
    corridors: edges.map(([a, b, lengthMm]) => ({ a, b, lengthMm })),
  };
}

describe('shortestPathsMm', () => {
  const g = graph(
    [1, 2, 3, 4, 5],
    [
      [1, 2, 10000],
      [1, 2, 8000], // parallel, shorter
      [2, 3, 10000],
      [1, 3, 25000],
      [3, 4, 5000],
      [4, 4, 1], // self-loop
    ],
  );

  it('computes integer-mm distances, using the shortest parallel Corridor', () => {
    const d = shortestPathsMm(g, 1);
    expect(d.get(1)).toBe(0);
    expect(d.get(2)).toBe(8000);
    expect(d.get(3)).toBe(18000);
    expect(d.get(4)).toBe(23000);
  });

  it('leaves unreachable Junctions absent', () => {
    const d = shortestPathsMm(g, 1);
    expect(d.has(5)).toBe(false);
    expect(d.size).toBe(4);
  });

  it('treats Corridors as undirected', () => {
    const d = shortestPathsMm(g, 4);
    expect(d.get(1)).toBe(23000);
    expect(d.get(4)).toBe(0);
  });

  it('returns an empty Map for an unknown source', () => {
    expect(shortestPathsMm(g, 99).size).toBe(0);
  });

  it('handles equal-length alternatives', () => {
    const sq = graph(
      [1, 2, 3, 4],
      [
        [1, 2, 5000],
        [1, 3, 5000],
        [2, 4, 5000],
        [3, 4, 5000],
      ],
    );
    expect(shortestPathsMm(sq, 1).get(4)).toBe(10000);
  });
});
