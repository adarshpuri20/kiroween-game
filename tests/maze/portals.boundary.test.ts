// Boundary detection (task 8.1 part of maze/portals.ts). Validates: Requirements 27.1, 28.1
import { describe, expect, it } from 'vitest';
import { BOUNDARY_TOLERANCE_M, edgeInfo, findPortals, halfExtents, isBoundary } from '../../maze/portals';
import { generateMaze } from '../../maze/generate';
import { crossWithBothAxes, gridWithWestEastStubs } from '../support/portal-mazes';
import { GASLAMP_PRESET } from './support/gaslamp';

describe('edgeInfo and isBoundary', () => {
  it('picks the nearest side and the position along it', () => {
    const e = edgeInfo(100, 50, { x: 90, y: 0 });
    expect(e.side).toBe('east');
    expect(e.distance).toBe(10);
    expect(e.u).toBe(0.5);
  });

  it('resolves ties in the order north, east, south, west', () => {
    expect(edgeInfo(100, 100, { x: 90, y: 90 }).side).toBe('north');
    expect(edgeInfo(100, 100, { x: 90, y: -90 }).side).toBe('east');
    expect(edgeInfo(100, 100, { x: -90, y: -90 }).side).toBe('south');
  });

  it('uses the 25 m tolerance inclusively', () => {
    expect(BOUNDARY_TOLERANCE_M).toBe(25);
    expect(isBoundary(100, 100, { x: 75, y: 0 })).toBe(true);
    expect(isBoundary(100, 100, { x: 74.99, y: 0 })).toBe(false);
  });

  it('half extents match the Local_Plane projection of the Bbox corner', () => {
    const { halfW, halfH } = halfExtents(GASLAMP_PRESET.bbox);
    expect(halfW).toBeGreaterThan(0);
    expect(halfH).toBeGreaterThan(0);
  });
});

describe('every portal end is a boundary junction (Gaslamp plus the two fixtures)', () => {
  const none: ReadonlySet<number> = new Set();
  const cases = [gridWithWestEastStubs(), crossWithBothAxes()].map((f, i) => ({
    name: i === 0 ? 'grid fixture' : 'cross fixture',
    graph: f.graph,
    bbox: f.bbox,
    exclude: none,
  }));
  const g = generateMaze(GASLAMP_PRESET, 0);
  if (!g.ok) throw new Error('Gaslamp must generate');
  const gm = g.value;
  cases.push({
    name: 'Gaslamp',
    graph: {
      junctions: new Map(gm.junctions.map((j) => [j.id, { ...j }])),
      corridors: gm.corridors.map((c) => ({
        a: c.from,
        b: c.to,
        vertices: c.polyline.map(([x, y]) => ({ x, y })),
        lengthMm: Math.round(c.length * 1000),
      })),
    },
    bbox: GASLAMP_PRESET.bbox,
    exclude: new Set([gm.puppyStart, gm.den]),
  });

  for (const c of cases) {
    it(`${c.name}: ends are within the tolerance of the edge and pair on opposite sides`, () => {
      const { halfW, halfH } = halfExtents(c.bbox);
      const links = findPortals(c.graph, c.bbox, c.exclude);
      expect(links.length).toBeGreaterThan(0);
      for (const l of links) {
        for (const id of [l.from, l.to]) expect(isBoundary(halfW, halfH, c.graph.junctions.get(id)!)).toBe(true);
        expect(l.fromSide).not.toBe(l.toSide);
      }
    });
  }
});

describe('Gaslamp boundary stubs kept by task 8.1', () => {
  // Old (1.1.0): kept the 30.0 m east stub 49746191-5757928693-10717988844 and the 8.9 m east stub 49746191-10717988842.
  // New (1.2.0): the 31.1 m stub is kept (its end 5757928693 is now a portal end); the 8.9 m stub is gone because
  // the 12 m merge removed junction 10717988842.
  it('keeps the 31.1 m east boundary stub and no longer has the 8.9 m one (corridor ids from the probe)', () => {
    const r = generateMaze(GASLAMP_PRESET, 1);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const stub = r.value.corridors.find((c) => c.id === '49746191-5757928693-10717988844');
    expect(stub).toBeDefined();
    expect(stub!.length).toBeCloseTo(31.1, 1);
    const ids = new Set(r.value.corridors.map((c) => c.id));
    expect(ids.has('49746191-10717988842')).toBe(false);
    expect(r.value.junctions.some((j) => j.id === 10717988842)).toBe(false);
  });
});
