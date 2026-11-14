import { describe, expect, it } from 'vitest';
import type { GCorridor, GJunction, Graph } from '../../maze/graph-types';
import { chooseStartAndDen } from '../../maze/start-den';

function graph(js: [number, number, number][], edges: [number, number, number][]): Graph {
  const junctions = new Map<number, GJunction>(js.map(([id, x, y]) => [id, { id, x, y }]));
  const corridors: GCorridor[] = edges.map(([a, b, lengthMm]) => ({ a, b, vertices: [], lengthMm }));
  return { junctions, corridors };
}

describe('chooseStartAndDen', () => {
  it('picks the Junction nearest the origin as Puppy_Start and the farthest by path as Den', () => {
    const g = graph(
      [
        [1, 30, 0],
        [2, 5, 0],
        [3, 0, 40],
        [4, -50, 0],
      ],
      [
        [1, 2, 25000],
        [2, 3, 6000],
        [3, 4, 70000],
      ],
    );
    const r = chooseStartAndDen(g)!;
    expect(r.puppyStart).toBe(2);
    // Distances from 2: 1=25000, 3=6000, 4=76000
    expect(r.den).toBe(4);
    expect(r.distFromStartMm.get(4)).toBe(76000);
    expect(r.distFromStartMm.get(2)).toBe(0);
  });

  it('breaks Puppy_Start ties to the smallest Junction_ID', () => {
    const g = graph(
      [
        [7, 10, 0],
        [3, -10, 0],
        [5, 0, 10],
      ],
      [
        [7, 3, 1000],
        [3, 5, 1000],
      ],
    );
    expect(chooseStartAndDen(g)!.puppyStart).toBe(3);
  });

  it('compares distance in integer centimetres', () => {
    // 0.004 and 0.001 both round to 0 cm, so they tie and the smaller ID wins.
    const g = graph(
      [
        [9, 0.004, 0],
        [4, 0, 0.001],
      ],
      [[9, 4, 1000]],
    );
    expect(chooseStartAndDen(g)!.puppyStart).toBe(4);
  });

  it('breaks Den ties to the smallest Junction_ID', () => {
    const g = graph(
      [
        [1, 0, 0],
        [8, 20, 0],
        [6, -20, 0],
        [4, 0, 20],
      ],
      [
        [1, 8, 20000],
        [1, 6, 20000],
        [1, 4, 5000],
      ],
    );
    const r = chooseStartAndDen(g)!;
    expect(r.puppyStart).toBe(1);
    expect(r.den).toBe(6);
  });

  it('uses path length, not straight-line distance, for the Den', () => {
    const g = graph(
      [
        [1, 0, 0],
        [2, 100, 0],
        [3, 1, 0],
      ],
      [
        [1, 2, 1000],
        [1, 3, 9000],
      ],
    );
    expect(chooseStartAndDen(g)!.den).toBe(3);
  });

  it('ignores unreachable Junctions', () => {
    const g = graph(
      [
        [1, 0, 0],
        [2, 5, 0],
        [3, 900, 900],
      ],
      [[1, 2, 5000]],
    );
    expect(chooseStartAndDen(g)!.den).toBe(2);
  });

  it('returns null with no Junctions, one Junction, or no reachable Den', () => {
    expect(chooseStartAndDen(graph([], []))).toBeNull();
    expect(chooseStartAndDen(graph([[1, 0, 0]], []))).toBeNull();
    expect(
      chooseStartAndDen(
        graph(
          [
            [1, 0, 0],
            [2, 5, 5],
          ],
          [],
        ),
      ),
    ).toBeNull();
  });
});
