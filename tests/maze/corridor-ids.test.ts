import { describe, expect, it } from 'vitest';
import { assignCorridorIds } from '../../maze/corridor-ids';
import type { GCorridor, Vertex } from '../../maze/graph-types';

function corridor(a: number, b: number, vertices: Vertex[], lengthMm: number): GCorridor {
  return { a, b, vertices, lengthMm };
}

describe('assignCorridorIds', () => {
  it('uses {low}-{high} when there is no interior vertex', () => {
    const vs: Vertex[] = [
      { x: 0, y: 0, osm: 1 },
      { x: 10, y: 0, osm: 2 },
    ];
    const out = assignCorridorIds([corridor(1, 2, vs, 10000)]);
    expect(out).toHaveLength(1);
    expect(out[0]!.id).toBe('1-2');
    expect(out[0]!.length).toBe(10);
    expect(out[0]!.polyline).toEqual([
      [0, 0],
      [10, 0],
    ]);
  });

  it('uses {low}-{high}-{firstInterior} and orients low to high', () => {
    const vs: Vertex[] = [
      { x: 10, y: 0, osm: 2 },
      { x: 5, y: 0, osm: 100 },
      { x: 0, y: 0, osm: 1 },
    ];
    const out = assignCorridorIds([corridor(2, 1, vs, 10000)]);
    expect(out[0]!.id).toBe('1-2-100');
    expect(out[0]!.from).toBe(1);
    expect(out[0]!.to).toBe(2);
    expect(out[0]!.polyline).toEqual([
      [0, 0],
      [5, 0],
      [10, 0],
    ]);
  });

  it('gives colliding IDs ~2, ~3 ordered by length', () => {
    const mk = (y: number): Vertex[] => [
      { x: 0, y: 0, osm: 1 },
      { x: 5, y, osm: 100 },
      { x: 10, y: 0, osm: 2 },
    ];
    const out = assignCorridorIds([
      corridor(1, 2, mk(9), 20000),
      corridor(1, 2, mk(1), 10100),
      corridor(1, 2, mk(5), 15000),
    ]);
    expect(out.map((c) => c.id)).toEqual(['1-2-100', '1-2-100~2', '1-2-100~3']);
    expect(out.map((c) => c.length)).toEqual([10.1, 15, 20]);
  });

  it('breaks equal-length collisions by vertex list, independent of input order', () => {
    const lo: Vertex[] = [
      { x: 0, y: 0, osm: 1 },
      { x: 5, y: -1, osm: 100 },
      { x: 10, y: 0, osm: 2 },
    ];
    const hi: Vertex[] = [
      { x: 0, y: 0, osm: 1 },
      { x: 5, y: 1, osm: 100 },
      { x: 10, y: 0, osm: 2 },
    ];
    const one = assignCorridorIds([corridor(1, 2, lo, 10000), corridor(1, 2, hi, 10000)]);
    const two = assignCorridorIds([corridor(1, 2, hi, 10000), corridor(1, 2, lo, 10000)]);
    expect(one).toEqual(two);
    expect(one[0]!.polyline[1]).toEqual([5, -1]);
    expect(one[1]!.id).toBe('1-2-100~2');
  });

  it('orients a loop so the smaller first interior OSM ID comes first', () => {
    const pts = (ids: number[]): Vertex[] => [
      { x: 0, y: 0, osm: 1 },
      ...ids.map((osm, i): Vertex => ({ x: i + 1, y: i + 1, osm })),
      { x: 0, y: 0, osm: 1 },
    ];
    const fwd = assignCorridorIds([corridor(1, 1, pts([5, 3, 9]), 30000)]);
    expect(fwd[0]!.id).toBe('1-1-5');
    expect(fwd[0]!.polyline[1]).toEqual([1, 1]);

    const rev = assignCorridorIds([corridor(1, 1, pts([9, 3, 5]), 30000)]);
    expect(rev[0]!.id).toBe('1-1-5');
    expect(rev[0]!.polyline[1]).toEqual([3, 3]);
  });

  it('returns Corridors sorted by id in UTF-16 order and does not mutate input', () => {
    const v = (a: number, b: number): Vertex[] => [
      { x: 0, y: 0, osm: a },
      { x: 1, y: 0, osm: b },
    ];
    const input = [corridor(2, 3, v(2, 3), 1000), corridor(10, 11, v(10, 11), 1000)];
    const copy = JSON.parse(JSON.stringify(input));
    const out = assignCorridorIds(input);
    expect(out.map((c) => c.id)).toEqual(['10-11', '2-3']);
    expect(input).toEqual(copy);
  });
});
