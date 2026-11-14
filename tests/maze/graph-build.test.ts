// Unit tests for buildGraph. Validates: Requirements 5.1, 5.2, 5.3, 5.4, 5.6, 5.9
import { describe, expect, it } from 'vitest';
import type { WaySegment } from '../../maze/clip';
import { buildGraph } from '../../maze/graph-build';
import type { Pt } from '../../maze/graph-types';

function posOf(entries: Record<number, [number, number]>): Map<number, Pt> {
  return new Map(Object.entries(entries).map(([k, [x, y]]) => [Number(k), { x, y }]));
}

const seg = (wayId: number, ...nodeIds: number[]): WaySegment => ({ wayId, nodeIds });
const ids = (g: ReturnType<typeof buildGraph>): number[] => [...g.junctions.keys()].sort((a, b) => a - b);

describe('buildGraph', () => {
  it('T junction: the shared node of Degree 3 becomes a Junction', () => {
    const pos = posOf({ 1: [0, 0], 2: [10, 0], 3: [20, 0], 4: [10, 10] });
    const g = buildGraph([seg(1, 1, 2, 3), seg(2, 2, 4)], pos);
    expect(ids(g)).toEqual([1, 2, 3, 4]);
    expect(g.corridors).toHaveLength(3);
    expect(g.corridors.every((c) => c.a === 2 || c.b === 2)).toBe(true);
  });

  it('cross junction: the shared node of Degree 4 becomes a Junction', () => {
    const pos = posOf({ 1: [0, 0], 2: [10, 0], 3: [20, 0], 4: [10, -10], 5: [10, 10] });
    const g = buildGraph([seg(1, 1, 2, 3), seg(2, 4, 2, 5)], pos);
    expect(ids(g)).toEqual([1, 2, 3, 4, 5]);
    expect(g.corridors).toHaveLength(4);
  });

  it('two ways joined end to end make one Corridor and no Junction at the join', () => {
    const pos = posOf({ 1: [0, 0], 2: [3, 4], 3: [3, 14] });
    const g = buildGraph([seg(1, 1, 2), seg(2, 2, 3)], pos);
    expect(ids(g)).toEqual([1, 3]);
    expect(g.corridors).toHaveLength(1);
    const c = g.corridors[0]!;
    expect([c.a, c.b]).toEqual([1, 3]);
    expect(c.vertices.map((v) => v.osm)).toEqual([1, 2, 3]);
    expect(c.lengthMm).toBe(15000);
  });

  it('a bridge without a shared node does not connect, even where ways cross', () => {
    const pos = posOf({ 1: [-10, 0], 2: [10, 0], 3: [0, -10], 4: [0, 10] });
    const g = buildGraph([seg(1, 1, 2), seg(2, 3, 4)], pos);
    expect(ids(g)).toEqual([1, 2, 3, 4]);
    expect(g.corridors).toHaveLength(2);
  });

  it('ignores oneway: extra tags change nothing', () => {
    const pos = posOf({ 1: [0, 0], 2: [10, 0], 3: [20, 0], 4: [10, 10] });
    const plain = buildGraph([seg(1, 1, 2, 3), seg(2, 2, 4)], pos);
    const tagged = buildGraph(
      [{ ...seg(1, 1, 2, 3), oneway: true } as WaySegment, { ...seg(2, 2, 4), oneway: 'yes' } as WaySegment],
      pos,
    );
    expect(tagged).toEqual(plain);
  });

  it('closed loop: smallest node ID becomes the Junction and the Corridor is a self-loop', () => {
    const pos = posOf({ 5: [0, 0], 3: [10, 0], 9: [10, 10] });
    const g = buildGraph([seg(1, 5, 3, 9, 5)], pos);
    expect(ids(g)).toEqual([3]);
    expect(g.corridors).toHaveLength(1);
    const c = g.corridors[0]!;
    expect([c.a, c.b]).toEqual([3, 3]);
    expect(c.vertices).toHaveLength(4);
    expect(c.vertices[0]!.osm).toBe(3);
    expect(c.vertices[3]!.osm).toBe(3);
  });

  it('parallel Corridors between the same two Junctions are both kept', () => {
    const pos = posOf({ 0: [-10, 0], 1: [0, 0], 2: [20, 0], 3: [10, 5], 9: [30, 0] });
    const g = buildGraph([seg(1, 0, 1), seg(2, 1, 2), seg(3, 1, 3, 2), seg(4, 2, 9)], pos);
    expect(ids(g)).toEqual([0, 1, 2, 9]);
    const between = g.corridors.filter((c) => (c.a === 1 && c.b === 2) || (c.a === 2 && c.b === 1));
    expect(between).toHaveLength(2);
    expect(between.map((c) => c.vertices.length).sort()).toEqual([2, 3]);
  });

  it('skips edges whose nodes have no position', () => {
    const pos = posOf({ 1: [0, 0], 2: [10, 0] });
    const g = buildGraph([seg(1, 1, 2, 3)], pos);
    expect(g.corridors).toHaveLength(1);
    expect(ids(g)).toEqual([1, 2]);
  });

  it('is deterministic and does not depend on segment input order', () => {
    const pos = posOf({ 1: [0, 0], 2: [10, 0], 3: [20, 0], 4: [10, 10] });
    const a = buildGraph([seg(1, 1, 2, 3), seg(2, 2, 4)], pos);
    const b = buildGraph([seg(2, 2, 4), seg(1, 1, 2, 3)], pos);
    expect(b).toEqual(a);
  });
});
