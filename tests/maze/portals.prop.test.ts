// Property 27: portal detection and pairing. Validates: Requirements 27.1, 28.1, 28.2, 28.3
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { generateMaze } from '../../maze/generate';
import { junctionDegrees } from '../../maze/graph-types';
import type { GCorridor, GJunction, Graph } from '../../maze/graph-types';
import {
  BOUNDARY_TOLERANCE_M,
  PORTAL_MIN_SEPARATION_M,
  edgeInfo,
  findPortals,
  findPortalsDetailed,
  halfExtents,
} from '../../maze/portals';
import type { Bbox } from '../../maze/types';
import { propConfig } from '../support/prop-config';
import { crossWithBothAxes, gridWithWestEastStubs } from '../support/portal-mazes';
import { GASLAMP_PRESET } from './support/gaslamp';
import { syntheticPresetArb } from './support/synthetic-extract';

const NAME = 'Feature: characters-feel-world, Property 27: portal detection and pairing';

type Case = { graph: Graph; bbox: Bbox; exclude: Set<number>; shuffleKey: number[] };

function link(p: GJunction, q: GJunction): GCorridor {
  return {
    a: p.id,
    b: q.id,
    vertices: [{ x: p.x, y: p.y }, { x: q.x, y: q.y }],
    lengthMm: Math.max(1, Math.round(Math.hypot(p.x - q.x, p.y - q.y) * 1000)),
  };
}

const bboxArb: fc.Arbitrary<Bbox> = fc
  .tuple(
    fc.integer({ min: -600, max: 600 }).map((v) => v / 10),
    fc.integer({ min: -1700, max: 1700 }).map((v) => v / 10),
    fc.integer({ min: 40, max: 120 }).map((v) => v / 10000),
    fc.integer({ min: 40, max: 120 }).map((v) => v / 10000),
  )
  .map(([lat, lon, h, w]) => ({ south: lat, west: lon, north: lat + h, east: lon + w }));

const stubArb = fc.record({
  side: fc.constantFrom('west', 'east', 'south', 'north'),
  u: fc.integer({ min: 0, max: 1000 }).map((v) => v / 1000),
  inset: fc.integer({ min: 0, max: 400 }).map((v) => v / 10), // 0..40 m, straddles the 25 m tolerance
  interior: fc.boolean(),
});

const caseArb: fc.Arbitrary<Case> = fc
  .tuple(bboxArb, fc.array(stubArb, { minLength: 0, maxLength: 14 }), fc.array(fc.nat(30), { maxLength: 4 }), fc.array(fc.nat(), { minLength: 40, maxLength: 40 }))
  .map(([bbox, stubs, excl, shuffleKey]) => {
    const { halfW, halfH } = halfExtents(bbox);
    const hubA: GJunction = { id: 1, x: 0, y: 0 };
    const hubB: GJunction = { id: 2, x: 10, y: 10 };
    const junctions: GJunction[] = [hubA, hubB];
    const corridors: GCorridor[] = [link(hubA, hubB)];
    stubs.forEach((s, i) => {
      const id = 100 + i;
      const t = s.u * 2 - 1;
      const inset = s.interior ? 80 + s.inset * 3 : s.inset;
      let x = 0;
      let y = 0;
      if (s.side === 'west') ((x = -halfW + inset), (y = t * halfH));
      else if (s.side === 'east') ((x = halfW - inset), (y = t * halfH));
      else if (s.side === 'south') ((y = -halfH + inset), (x = t * halfW));
      else ((y = halfH - inset), (x = t * halfW));
      const j: GJunction = { id, x, y };
      junctions.push(j);
      corridors.push(link(hubA, j));
    });
    const ids = junctions.map((j) => j.id);
    const exclude = new Set(excl.map((k) => ids[k % ids.length]!));
    return { graph: { junctions: new Map(junctions.map((j) => [j.id, j])), corridors }, bbox, exclude, shuffleKey };
  });

/** Reorders junctions and corridors, and flips corridor direction, from a numeric key. */
function reorder(g: Graph, key: number[]): Graph {
  const order = <T>(xs: T[], off: number) =>
    xs.map((x, i) => ({ x, k: key[(i + off) % key.length]! })).sort((p, q) => p.k - q.k).map((e) => e.x);
  const js = order([...g.junctions.values()], 0);
  const cs = order(g.corridors, 7).map((c, i) =>
    key[i % key.length]! % 2 === 0
      ? c
      : { a: c.b, b: c.a, vertices: [...c.vertices].reverse(), lengthMm: c.lengthMm },
  );
  return { junctions: new Map(js.map((j) => [j.id, j])), corridors: cs };
}

/** Checks every clause of Property 27 for one graph. Returns the portals. */
function checkProperty(graph: Graph, bbox: Bbox, exclude: ReadonlySet<number>, key: number[]) {
  const { halfW, halfH } = halfExtents(bbox);
  const degrees = junctionDegrees(graph);
  const candidates = new Map<number, ReturnType<typeof edgeInfo> & { x: number; y: number }>();
  for (const j of graph.junctions.values()) {
    const e = edgeInfo(halfW, halfH, j);
    if (degrees.get(j.id) === 1 && e.distance <= BOUNDARY_TOLERANCE_M && !exclude.has(j.id)) {
      candidates.set(j.id, { ...e, x: j.x, y: j.y });
    }
  }
  const { portals, endCaps } = findPortalsDetailed(graph, bbox, exclude);
  const used = new Set<number>();
  // Old rule: opposite sides only, |du| <= 0.25. New rule (design.md): any two different sides, no offset limit.
  for (const p of portals) {
    const a = candidates.get(p.from);
    const b = candidates.get(p.to);
    expect(a).toBeDefined();
    expect(b).toBeDefined();
    expect(p.from).not.toBe(p.to);
    expect(p.from).toBeLessThan(p.to);
    expect(a!.side).not.toBe(b!.side);
    expect([p.fromSide, p.toSide]).toEqual([a!.side, b!.side]);
    expect(Math.hypot(a!.x - b!.x, a!.y - b!.y)).toBeGreaterThanOrEqual(PORTAL_MIN_SEPARATION_M);
    expect(used.has(p.from)).toBe(false);
    expect(used.has(p.to)).toBe(false);
    used.add(p.from);
    used.add(p.to);
  }
  // Every candidate is in exactly one portal or exactly one cap; caps are sorted by id and carry their side.
  for (const c of endCaps) {
    const cand = candidates.get(c.junctionId);
    expect(cand).toBeDefined();
    expect(c.side).toBe(cand!.side);
    expect(used.has(c.junctionId)).toBe(false);
    used.add(c.junctionId);
  }
  expect(used.size).toBe(candidates.size);
  expect(endCaps.map((c) => c.junctionId)).toEqual(endCaps.map((c) => c.junctionId).sort((x, y) => x - y));
  expect(portals.map((p) => p.from)).toEqual(portals.map((p) => p.from).sort((x, y) => x - y));
  // Maximal: no two capped ends on different sides are 60 m or more apart (that is the only reason for a cap).
  for (const a of endCaps) {
    for (const b of endCaps) {
      if (a.junctionId >= b.junctionId) continue;
      const pa = candidates.get(a.junctionId)!;
      const pb = candidates.get(b.junctionId)!;
      if (pa.side !== pb.side) expect(Math.hypot(pa.x - pb.x, pa.y - pb.y)).toBeLessThan(PORTAL_MIN_SEPARATION_M);
    }
  }
  // Determinism: repeated call and any input ordering.
  expect(findPortalsDetailed(graph, bbox, exclude)).toEqual({ portals, endCaps });
  expect(findPortalsDetailed(reorder(graph, key), bbox, exclude)).toEqual({ portals, endCaps });
  expect(findPortals(graph, bbox, exclude)).toEqual(portals);
  // Empty exactly when no valid pair exists (brute force; old brute force also required opposite sides and |du| <= 0.25).
  const list = [...candidates.entries()];
  let anyValid = false;
  for (const [ia, a] of list) {
    for (const [ib, b] of list) {
      if (ia >= ib) continue;
      if (a.side !== b.side && Math.hypot(a.x - b.x, a.y - b.y) >= PORTAL_MIN_SEPARATION_M) anyValid = true;
    }
  }
  expect(portals.length === 0).toBe(!anyValid);
  return { portals, endCaps };
}

describe('Property 27: portal detection and pairing', () => {
  it('holds for random degree-1 boundary and interior stubs on a random bbox', () => {
    fc.assert(
      fc.property(caseArb, (c) => {
        checkProperty(c.graph, c.bbox, c.exclude, c.shuffleKey);
      }),
      propConfig(NAME),
    );
  });

  it('holds for the portal fixtures with random exclusions', () => {
    const fixtures = [gridWithWestEastStubs(), crossWithBothAxes()];
    fc.assert(
      fc.property(
        fc.constantFrom(0, 1),
        fc.array(fc.constantFrom(1, 10, 11, 20, 21, 22, 23, 24), { maxLength: 3 }),
        fc.array(fc.nat(), { minLength: 40, maxLength: 40 }),
        (idx, excl, key) => {
          const f = fixtures[idx]!;
          checkProperty(f.graph, f.bbox, new Set(excl), key);
        },
      ),
      propConfig(NAME),
    );
  });

  it('holds for the Gaslamp preset with random exclusions', () => {
    const g = generateMaze(GASLAMP_PRESET, 0);
    if (!g.ok) throw new Error('Gaslamp must generate');
    const m = g.value;
    const graph: Graph = {
      junctions: new Map(m.junctions.map((j) => [j.id, { ...j }])),
      corridors: m.corridors.map((c) => ({
        a: c.from,
        b: c.to,
        vertices: c.polyline.map(([x, y]) => ({ x, y })),
        lengthMm: Math.round(c.length * 1000),
      })),
    };
    const ids = m.junctions.map((j) => j.id);
    fc.assert(
      fc.property(
        fc.array(fc.constantFrom(...ids), { maxLength: 4 }),
        fc.array(fc.nat(), { minLength: 40, maxLength: 40 }),
        (excl, key) => {
          checkProperty(graph, GASLAMP_PRESET.bbox, new Set([m.puppyStart, m.den, ...excl]), key);
        },
      ),
      propConfig(NAME),
    );
  });

  it('holds for generated synthetic mazes, with portal ends kept off power-ups, start and den', () => {
    fc.assert(
      fc.property(syntheticPresetArb, fc.integer({ min: 0, max: 1000 }), fc.array(fc.nat(), { minLength: 40, maxLength: 40 }), (preset, seed, key) => {
        const r = generateMaze(preset, seed);
        if (!r.ok) return;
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
        const expected = checkProperty(graph, preset.bbox, new Set([m.puppyStart, m.den]), key);
        expect(m.portals ?? []).toEqual(expected.portals);
        expect(m.endCaps ?? []).toEqual(expected.endCaps);
        if (expected.portals.length === 0) expect('portals' in m).toBe(false);
        if (expected.endCaps.length === 0) expect('endCaps' in m).toBe(false);
        const ends = new Set((m.portals ?? []).flatMap((p) => [p.from, p.to]));
        for (const p of m.powerUps) expect(ends.has(p.junctionId)).toBe(false);
        expect(ends.has(m.puppyStart)).toBe(false);
        expect(ends.has(m.den)).toBe(false);
      }),
      propConfig(NAME),
    );
  });
});
