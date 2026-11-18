import { describe, expect, it } from 'vitest';
import { placePowerUps } from '../../maze/power-ups';
import type { PathGraph } from '../../maze/shortest-paths';

function graph(ids: number[], edges: [number, number, number][]): PathGraph {
  return {
    junctions: new Map(ids.map((id) => [id, {}])),
    corridors: edges.map(([a, b, lengthMm]) => ({ a, b, lengthMm })),
  };
}

// Line 1-2-3-4-5-6-7, each Corridor 10 m.
const line = graph(
  [1, 2, 3, 4, 5, 6, 7],
  [
    [1, 2, 10000],
    [2, 3, 10000],
    [3, 4, 10000],
    [4, 5, 10000],
    [5, 6, 10000],
    [6, 7, 10000],
  ],
);

describe('placePowerUps', () => {
  it('picks the Junction farthest from Puppy_Start and Den first', () => {
    expect(placePowerUps(line, 1, 7, 1)).toEqual([{ junctionId: 4 }]);
  });

  it('measures later picks against earlier picks, with ties to the smallest ID', () => {
    // After 4, candidates 2, 3, 5, 6 are all 10 m from the nearest chosen point.
    expect(placePowerUps(line, 1, 7, 2)).toEqual([{ junctionId: 2 }, { junctionId: 4 }]);
  });

  it('skips extraExclude junctions (portal ends) and behaves as before without it', () => {
    expect(placePowerUps(line, 1, 7, 1, new Set([4]))).toEqual([{ junctionId: 3 }]);
    expect(placePowerUps(line, 1, 7, 1, new Set())).toEqual(placePowerUps(line, 1, 7, 1));
    expect(placePowerUps(line, 1, 7, 10, new Set([2, 3])).map((p) => p.junctionId)).toEqual([4, 5, 6]);
  });

  it('never picks Puppy_Start or Den, and stops when candidates run out', () => {
    const r = placePowerUps(line, 1, 7, 10);
    expect(r.map((p) => p.junctionId)).toEqual([2, 3, 4, 5, 6]);
  });

  it('breaks equal-distance ties to the smallest Junction_ID', () => {
    const g = graph(
      [1, 2, 3, 4],
      [
        [1, 3, 10000],
        [2, 4, 10000],
        [1, 2, 20000],
      ],
    );
    expect(placePowerUps(g, 1, 2, 1)).toEqual([{ junctionId: 3 }]);
    expect(placePowerUps(g, 1, 2, 2)).toEqual([{ junctionId: 3 }, { junctionId: 4 }]);
  });

  it('returns the result sorted by Junction_ID', () => {
    // Greedy order is 6-ish first; output must still be ascending.
    const g = graph(
      [1, 2, 3, 4, 5],
      [
        [1, 5, 1000],
        [5, 4, 30000],
        [4, 3, 1000],
        [3, 2, 1000],
      ],
    );
    const ids = placePowerUps(g, 1, 2, 2).map((p) => p.junctionId);
    expect(ids).toEqual([...ids].sort((a, b) => a - b));
  });

  it('returns nothing for a count of 0 or a non-integer-invalid count', () => {
    expect(placePowerUps(line, 1, 7, 0)).toEqual([]);
    expect(placePowerUps(line, 1, 7, -3)).toEqual([]);
    expect(placePowerUps(line, 1, 7, Number.NaN)).toEqual([]);
  });

  it('treats a candidate unreachable from every source as infinitely far', () => {
    const g = graph(
      [1, 2, 3, 4],
      [
        [1, 2, 10000],
        [1, 3, 500],
      ],
    );
    expect(placePowerUps(g, 1, 2, 1)).toEqual([{ junctionId: 4 }]);
  });
});
