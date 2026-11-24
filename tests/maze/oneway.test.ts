// Unit tests for the one-way `dir` annotation and its propagation through dissolve and merge.
// Validates: Requirements 2.1, 2.10, 3.5
import { describe, expect, it } from 'vitest';
import { dissolve } from '../../maze/dissolve';
import { generateMaze } from '../../maze/generate';
import type { GCorridor, Graph } from '../../maze/graph-types';
import { polylineLengthMm } from '../../maze/graph-types';
import { mergeJunctions } from '../../maze/merge';
import { annotateDirections, onewayDirection } from '../../maze/oneway';
import { serializeMaze } from '../../maze/serialize';
import type { OsmWay } from '../../maze/types';
import { GASLAMP_PRESET } from './support/gaslamp';

function way(id: number, nodes: number[], oneway?: string): OsmWay {
  return { id, nodes, tags: oneway === undefined ? { highway: 'residential' } : { highway: 'residential', oneway } };
}

/** Corridor whose vertices carry the given OSM IDs on a straight line along x. */
function corridor(a: number, b: number, osm: number[], dir?: 1 | -1 | 0): GCorridor {
  const vertices = osm.map((id, i) => ({ x: i * 10, y: 0, osm: id }));
  const c: GCorridor = { a, b, vertices, lengthMm: polylineLengthMm(vertices) };
  if (dir !== undefined) c.dir = dir;
  return c;
}

function graphOf(ids: number[], corridors: GCorridor[]): Graph {
  return { junctions: new Map(ids.map((id) => [id, { id, x: id * 10, y: 0 }])), corridors };
}

describe('onewayDirection', () => {
  it('reads yes, true and 1 as forward, -1 as reversed, anything else as two-way', () => {
    expect(onewayDirection(way(1, [1, 2], 'yes'))).toBe(1);
    expect(onewayDirection(way(1, [1, 2], 'true'))).toBe(1);
    expect(onewayDirection(way(1, [1, 2], '1'))).toBe(1);
    expect(onewayDirection(way(1, [1, 2], '-1'))).toBe(-1);
    expect(onewayDirection(way(1, [1, 2], 'no'))).toBe(0);
    expect(onewayDirection(way(1, [1, 2], 'reversible'))).toBe(0);
    expect(onewayDirection(way(1, [1, 2]))).toBe(0);
  });
});

describe('annotateDirections', () => {
  const ways = [
    way(1, [1, 2, 3], 'yes'),
    way(2, [3, 4], '-1'),
    way(3, [4, 5]),
    way(4, [5, 6], 'yes'),
    way(5, [6, 7], 'yes'),
    way(6, [7, 8], '-1'),
  ];

  it('gives 1 along a one-way way and -1 when the corridor is stored reversed', () => {
    const g = graphOf([1, 3], [corridor(1, 3, [1, 2, 3]), corridor(3, 1, [3, 2, 1])]);
    const out = annotateDirections(g, ways);
    expect(out.corridors.map((c) => c.dir)).toEqual([1, -1]);
  });

  it('reads a -1 way against its node order', () => {
    const g = graphOf([3, 4], [corridor(3, 4, [3, 4]), corridor(4, 3, [4, 3])]);
    expect(annotateDirections(g, ways).corridors.map((c) => c.dir)).toEqual([-1, 1]);
  });

  it('gives 0 for two-way edges and for mixed or conflicting directions', () => {
    const g = graphOf(
      [4, 5, 6, 8],
      [corridor(4, 5, [4, 5]), corridor(5, 8, [5, 6, 7, 8])],
    );
    expect(annotateDirections(g, ways).corridors.map((c) => c.dir)).toEqual([0, 0]);
  });

  it('gives 0 when two ways disagree over the same node pair', () => {
    const g = graphOf([1, 2], [corridor(1, 2, [1, 2])]);
    const out = annotateDirections(g, [way(1, [1, 2], 'yes'), way(2, [2, 1], 'yes')]);
    expect(out.corridors[0]!.dir).toBe(0);
  });

  it('does not mutate its input', () => {
    const g = graphOf([1, 3], [corridor(1, 3, [1, 2, 3])]);
    annotateDirections(g, ways);
    expect(g.corridors[0]!.dir).toBeUndefined();
  });
});

describe('dir propagation', () => {
  it('dissolve flips dir of a corridor it reverses and keeps equal dirs', () => {
    // 1 -> 2 (dir 1), and 3 -> 2 stored reversed from 2's point of view: (3,2) dir 1 means 3 to 2.
    const g = graphOf([1, 2, 3], [corridor(1, 2, [1, 9, 2], 1), corridor(3, 2, [3, 8, 2], -1)]);
    const c = dissolve(g).graph.corridors[0]!;
    // Second corridor reversed to run 2 -> 3 gives dir 1; both agree.
    expect([c.a, c.b]).toEqual([1, 3]);
    expect(c.dir).toBe(1);
  });

  it('dissolve gives 0 when the joined corridors have unequal dir', () => {
    const g = graphOf([1, 2, 3], [corridor(1, 2, [1, 9, 2], 1), corridor(2, 3, [2, 8, 3], -1)]);
    expect(dissolve(g).graph.corridors[0]!.dir).toBe(0);
  });

  it('dissolve leaves dir absent when the graph was never annotated', () => {
    const g = graphOf([1, 2, 3], [corridor(1, 2, [1, 9, 2]), corridor(2, 3, [2, 8, 3])]);
    expect('dir' in dissolve(g).graph.corridors[0]!).toBe(false);
  });

  it('mergeJunctions copies dir', () => {
    const g: Graph = {
      junctions: new Map([
        [1, { id: 1, x: 0, y: 0 }],
        [2, { id: 2, x: 3, y: 0 }],
        [3, { id: 3, x: 100, y: 0 }],
      ]),
      corridors: [
        { a: 2, b: 3, vertices: [{ x: 3, y: 0, osm: 2 }, { x: 100, y: 0, osm: 3 }], lengthMm: 97000, dir: -1 },
      ],
    };
    const out = mergeJunctions(g, 8).graph.corridors[0]!;
    expect([out.a, out.b]).toEqual([1, 3]);
    expect(out.dir).toBe(-1);
  });
});

describe('dir stays internal', () => {
  it('never appears in serialised Maze output', () => {
    const m = generateMaze(GASLAMP_PRESET, 0);
    if (!m.ok) throw new Error('Gaslamp must build');
    expect(serializeMaze(m.value)).not.toContain('"dir"');
  });
});
