// Portal pairing (task 8.2). Validates: Requirements 27.1, 28.1, 28.2, 28.3, 28.4
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { Graph } from '../../maze/graph-types';
import { generateMaze } from '../../maze/generate';
import {
  PORTAL_MAX_OFFSET,
  PORTAL_MIN_SEPARATION_M,
  edgeInfo,
  findPortals,
  halfExtents,
} from '../../maze/portals';
import { crossWithBothAxes, gridWithWestEastStubs, PORTAL_BBOX } from '../support/portal-mazes';
import { GASLAMP_PRESET } from './support/gaslamp';

const NONE: ReadonlySet<number> = new Set();

describe('findPortals on fixtures', () => {
  it('pairs the west and east stub of the grid maze', () => {
    const f = gridWithWestEastStubs();
    const p = findPortals(f.graph, f.bbox, NONE);
    expect(p).toEqual([{ from: 10, to: 11, fromSide: 'west', toSide: 'east' }]);
  });

  it('pairs both axes of the cross maze and leaves the far north stub unpaired', () => {
    const f = crossWithBothAxes();
    const p = findPortals(f.graph, f.bbox, NONE);
    expect(p).toEqual([
      { from: 20, to: 21, fromSide: 'west', toSide: 'east' },
      { from: 22, to: 23, fromSide: 'south', toSide: 'north' },
    ]);
    const used = new Set(p.flatMap((x) => [x.from, x.to]));
    for (const id of f.unpaired) expect(used.has(id)).toBe(false);
  });

  it('excludes the given junctions (start, den, power-ups)', () => {
    const f = gridWithWestEastStubs();
    expect(findPortals(f.graph, f.bbox, new Set([10]))).toEqual([]);
    expect(findPortals(f.graph, f.bbox, new Set([11]))).toEqual([]);
  });

  it('keeps links sorted by from, with from < to', () => {
    const f = crossWithBothAxes();
    const p = findPortals(f.graph, f.bbox, NONE);
    for (const x of p) expect(x.from).toBeLessThan(x.to);
    expect(p.map((x) => x.from)).toEqual([...p.map((x) => x.from)].sort((a, b) => a - b));
  });

  it('does not pair ends closer than 60 m', () => {
    expect(PORTAL_MIN_SEPARATION_M).toBe(60);
    expect(PORTAL_MAX_OFFSET).toBe(0.25);
    const { halfW, halfH } = halfExtents(PORTAL_BBOX);
    // A tiny map where west and east stubs are only ~50 m apart cannot exist inside one bbox of this size,
    // so use a west and a north stub next to a corner: different axes, never paired.
    const graph: Graph = {
      junctions: new Map([
        [1, { id: 1, x: 0, y: 0 }],
        [2, { id: 2, x: -halfW + 5, y: halfH - 5 }],
        [3, { id: 3, x: -halfW + 40, y: halfH - 5 }],
      ]),
      corridors: [
        { a: 1, b: 2, vertices: [{ x: 0, y: 0 }, { x: -halfW + 5, y: halfH - 5 }], lengthMm: 1000 },
        { a: 1, b: 3, vertices: [{ x: 0, y: 0 }, { x: -halfW + 40, y: halfH - 5 }], lengthMm: 1000 },
      ],
    };
    expect(findPortals(graph, PORTAL_BBOX, NONE)).toEqual([]);
  });

  it('gives an empty list when no pair exists', () => {
    const f = crossWithBothAxes();
    expect(findPortals(f.graph, f.bbox, new Set([21, 23]))).toEqual([]);
  });

  it('ignores junctions that are not degree 1', () => {
    const f = gridWithWestEastStubs();
    f.graph.corridors.push({ a: 10, b: 4, vertices: [{ x: 0, y: 0 }, { x: 1, y: 1 }], lengthMm: 1000 });
    expect(findPortals(f.graph, f.bbox, NONE)).toEqual([]);
  });
});

describe('findPortals determinism', () => {
  it('does not depend on junction or corridor order', () => {
    const f = crossWithBothAxes();
    const expected = findPortals(f.graph, f.bbox, NONE);
    const js = [...f.graph.junctions.values()];
    fc.assert(
      fc.property(fc.shuffledSubarray(js, { minLength: js.length }), fc.integer({ min: 0, max: 4 }), (jShuf, rot) => {
        const corridors = [...f.graph.corridors.slice(rot), ...f.graph.corridors.slice(0, rot)].reverse();
        const g: Graph = { junctions: new Map(jShuf.map((j) => [j.id, j])), corridors };
        expect(findPortals(g, f.bbox, NONE)).toEqual(expected);
      }),
      { numRuns: 50 },
    );
  });
});

describe('Gaslamp portals', () => {
  const r = generateMaze(GASLAMP_PRESET, 0);
  if (!r.ok) throw new Error('Gaslamp must generate');
  const m = r.value;
  const graph: Graph = {
    junctions: new Map(m.junctions.map((j) => [j.id, { ...j }])),
    corridors: m.corridors.map((c) => ({
      a: c.from,
      b: c.to,
      vertices: c.polyline.map(([x, y]) => ({ x, y })),
      lengthMm: Math.round(c.length * 1000),
    })),
  };
  const powerUpIds = m.powerUps.map((p) => p.junctionId);

  it('portals first (Forest, 2026-11-18): Puppy_Start, Den and power-ups (recorded)', () => {
    expect(m.puppyStart).toBe(49426597); // unchanged
    expect(m.den).toBe(10251078306); // unchanged
    // Old (power-ups first): [49295383, 3843174826, 5757928693, 10040852408]
    expect(powerUpIds).toEqual([49112939, 49295383, 3843174826, 5757928693]);
  });

  it('Gaslamp has one west-east portal, 10040852408 to 10717988842', () => {
    expect(m.portals).toEqual([{ from: 10040852408, to: 10717988842, fromSide: 'west', toSide: 'east' }]);
  });

  it('pairs east 10717988842 with west 10040852408 when only start and den are excluded', () => {
    const p = findPortals(graph, GASLAMP_PRESET.bbox, new Set([m.puppyStart, m.den]));
    expect(p).toEqual([{ from: 10040852408, to: 10717988842, fromSide: 'west', toSide: 'east' }]);
    const { halfW, halfH } = halfExtents(GASLAMP_PRESET.bbox);
    const a = edgeInfo(halfW, halfH, graph.junctions.get(10040852408)!);
    const b = edgeInfo(halfW, halfH, graph.junctions.get(10717988842)!);
    expect(Math.round(Math.abs(a.u - b.u) * 1e6)).toBe(198398);
  });

  it('never uses a power-up junction, Puppy_Start or Den as a portal end', () => {
    const ends = (m.portals ?? []).flatMap((x) => [x.from, x.to]);
    for (const id of [m.puppyStart, m.den, ...powerUpIds]) expect(ends).not.toContain(id);
  });
});
