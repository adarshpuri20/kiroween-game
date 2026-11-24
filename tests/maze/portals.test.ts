// Portal pairing (task 8.2). Validates: Requirements 27.1, 28.1, 28.2, 28.3, 28.4
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { Graph } from '../../maze/graph-types';
import { generateMaze } from '../../maze/generate';
import {
  PORTAL_MIN_SEPARATION_M,
  edgeInfo,
  findPortals,
  findPortalsDetailed,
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

  it('pairs both axes of the cross maze and caps the far north stub (was: left it unpaired)', () => {
    const f = crossWithBothAxes();
    const r = findPortalsDetailed(f.graph, f.bbox, NONE);
    expect(r.portals).toEqual([
      { from: 20, to: 21, fromSide: 'west', toSide: 'east' },
      { from: 22, to: 23, fromSide: 'south', toSide: 'north' },
    ]);
    const used = new Set(r.portals.flatMap((x) => [x.from, x.to]));
    for (const id of f.unpaired) expect(used.has(id)).toBe(false);
    // New: the leftover is reported as an End_Cap instead of silently staying a dead end.
    expect(r.endCaps).toEqual([{ junctionId: 24, side: 'north' }]);
  });

  it('has no offset limit: a south stub pairs with a north stub far along the edge', () => {
    // Old: excluding 21 and 23 left an empty list (22 and 24 were 0.45 apart, above the 0.25 limit).
    const f = crossWithBothAxes();
    const r = findPortalsDetailed(f.graph, f.bbox, new Set([21, 23]));
    expect(r.portals).toEqual([{ from: 22, to: 24, fromSide: 'south', toSide: 'north' }]);
    expect(r.endCaps).toEqual([{ junctionId: 20, side: 'west' }]);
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

  it('gives an empty list and two caps when the only stubs share one side', () => {
    // Old: excluding 21 and 23 gave []. Now that case pairs (see above), so exclude the west, east and south stubs.
    const f = crossWithBothAxes();
    const r = findPortalsDetailed(f.graph, f.bbox, new Set([20, 21, 22]));
    expect(r.portals).toEqual([]);
    expect(r.endCaps).toEqual([
      { junctionId: 23, side: 'north' },
      { junctionId: 24, side: 'north' },
    ]);
  });

  it('pairs a leftover west stub with a north stub on the adjacent side (60 m or more apart)', () => {
    const { halfW, halfH } = halfExtents(PORTAL_BBOX);
    const graph: Graph = {
      junctions: new Map([
        [1, { id: 1, x: 0, y: 0 }],
        [2, { id: 2, x: -halfW + 5, y: halfH - 100 }],
        [3, { id: 3, x: -halfW + 20, y: halfH - 5 }],
      ]),
      corridors: [
        { a: 1, b: 2, vertices: [{ x: 0, y: 0 }, { x: -halfW + 5, y: halfH - 100 }], lengthMm: 1000 },
        { a: 1, b: 3, vertices: [{ x: 0, y: 0 }, { x: -halfW + 20, y: halfH - 5 }], lengthMm: 1000 },
      ],
    };
    const r = findPortalsDetailed(graph, PORTAL_BBOX, NONE);
    expect(r.portals).toEqual([{ from: 2, to: 3, fromSide: 'west', toSide: 'north' }]);
    expect(r.endCaps).toEqual([]);
  });

  it('caps two stubs on adjacent sides that are under 60 m apart', () => {
    const { halfW, halfH } = halfExtents(PORTAL_BBOX);
    const graph: Graph = {
      junctions: new Map([
        [1, { id: 1, x: 0, y: 0 }],
        [2, { id: 2, x: -halfW + 5, y: halfH - 40 }],
        [3, { id: 3, x: -halfW + 20, y: halfH - 5 }],
      ]),
      corridors: [
        { a: 1, b: 2, vertices: [{ x: 0, y: 0 }, { x: -halfW + 5, y: halfH - 40 }], lengthMm: 1000 },
        { a: 1, b: 3, vertices: [{ x: 0, y: 0 }, { x: -halfW + 20, y: halfH - 5 }], lengthMm: 1000 },
      ],
    };
    const r = findPortalsDetailed(graph, PORTAL_BBOX, NONE);
    expect(r.portals).toEqual([]);
    expect(r.endCaps.map((c) => c.junctionId)).toEqual([2, 3]);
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
    // Generator 1.1.0: [49112939, 49295383, 3843174826, 5757928693]. Generator 1.2.0 (3 links, none of them a power-up):
    expect(powerUpIds).toEqual([49080849, 49112939, 49295383, 49746191]);
  });

  const LINKS = [
    { from: 3843174826, to: 10040862974, fromSide: 'north', toSide: 'west' },
    { from: 3843174827, to: 10040862980, fromSide: 'north', toSide: 'west' },
    { from: 5757928693, to: 10040852408, fromSide: 'east', toSide: 'west' },
  ];

  it('Gaslamp has three links (was one west-east link, 10040852408 to 10717988842) and no End_Cap', () => {
    expect(m.portals).toEqual(LINKS);
    expect(m.endCaps ?? []).toEqual([]);
  });

  it('gives the same links when only start and den are excluded; the west-east link costs |du| 248909', () => {
    const r = findPortalsDetailed(graph, GASLAMP_PRESET.bbox, new Set([m.puppyStart, m.den]));
    expect(r.portals).toEqual(LINKS);
    expect(r.endCaps).toEqual([]);
    const { halfW, halfH } = halfExtents(GASLAMP_PRESET.bbox);
    const a = edgeInfo(halfW, halfH, graph.junctions.get(5757928693)!);
    const b = edgeInfo(halfW, halfH, graph.junctions.get(10040852408)!);
    expect(Math.round(Math.abs(a.u - b.u) * 1e6)).toBe(248909); // old pair: 198398
  });

  it('never uses a power-up junction, Puppy_Start or Den as a portal end', () => {
    const ends = (m.portals ?? []).flatMap((x) => [x.from, x.to]);
    for (const id of [m.puppyStart, m.den, ...powerUpIds]) expect(ends).not.toContain(id);
  });
});
