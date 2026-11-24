// Edge-wrap pairing with End_Caps (task 3.6). Validates: Requirements 2.6, 2.7, 2.8, 2.9, 2.11, 3.4
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { GJunction, Graph } from '../../maze/graph-types';
import { findPortals, findPortalsDetailed, halfExtents } from '../../maze/portals';
import { PORTAL_BBOX } from '../support/portal-mazes';

const NONE: ReadonlySet<number> = new Set();
const { halfW, halfH } = halfExtents(PORTAL_BBOX);

/** Every stub joins hub 1 at the centre, so each stub has degree 1. */
function stubs(list: GJunction[]): Graph {
  const hub: GJunction = { id: 1, x: 0, y: 0 };
  const all = [hub, ...list];
  return {
    junctions: new Map(all.map((j) => [j.id, j])),
    corridors: list.map((s) => ({
      a: 1,
      b: s.id,
      vertices: [{ x: 0, y: 0 }, { x: s.x, y: s.y }],
      lengthMm: Math.round(Math.hypot(s.x, s.y) * 1000),
    })),
  };
}

const W = (id: number, y: number): GJunction => ({ id, x: -halfW + 5, y });
const E = (id: number, y: number): GJunction => ({ id, x: halfW - 5, y });
const N = (id: number, x: number): GJunction => ({ id, x, y: halfH - 5 });
const S = (id: number, x: number): GJunction => ({ id, x, y: -halfH + 5 });

describe('findPortalsDetailed', () => {
  it('has no offset limit on opposite sides', () => {
    const r = findPortalsDetailed(stubs([W(10, -250), E(11, 250)]), PORTAL_BBOX, NONE);
    expect(r.portals).toEqual([{ from: 10, to: 11, fromSide: 'west', toSide: 'east' }]);
    expect(r.endCaps).toEqual([]);
  });

  it('pairs leftovers on adjacent sides', () => {
    const r = findPortalsDetailed(stubs([W(10, 0), N(11, 0)]), PORTAL_BBOX, NONE);
    expect(r.portals).toEqual([{ from: 10, to: 11, fromSide: 'west', toSide: 'north' }]);
    expect(r.endCaps).toEqual([]);
  });

  it('prefers opposite sides first, then pairs the rest, and caps the odd end', () => {
    const r = findPortalsDetailed(stubs([W(10, 0), E(11, 200), N(12, 0)]), PORTAL_BBOX, NONE);
    expect(r.portals).toEqual([{ from: 10, to: 11, fromSide: 'west', toSide: 'east' }]);
    expect(r.endCaps).toEqual([{ junctionId: 12, side: 'north' }]);
  });

  it('caps both ends when they are closer than 60 m, and never pairs same-side ends', () => {
    const near = findPortalsDetailed(stubs([W(10, 290), N(11, -halfW + 40)]), PORTAL_BBOX, NONE);
    expect(near.portals).toEqual([]);
    expect(near.endCaps.map((c) => c.junctionId)).toEqual([10, 11]);
    const same = findPortalsDetailed(stubs([W(10, -100), W(11, 100)]), PORTAL_BBOX, NONE);
    expect(same.portals).toEqual([]);
    expect(same.endCaps).toEqual([
      { junctionId: 10, side: 'west' },
      { junctionId: 11, side: 'west' },
    ]);
  });

  it('breaks cost ties by lower id, then higher id', () => {
    const g = stubs([W(10, 0), { id: 11, x: -halfW + 6, y: 0 }, E(20, 0), { id: 21, x: halfW - 6, y: 0 }]);
    const r = findPortalsDetailed(g, PORTAL_BBOX, NONE);
    expect(r.portals.map((p) => [p.from, p.to])).toEqual([[10, 20], [11, 21]]);
  });

  it('skips excluded junctions and leaves them out of the caps', () => {
    const r = findPortalsDetailed(stubs([W(10, 0), E(11, 0), S(12, 0)]), PORTAL_BBOX, new Set([10]));
    expect(r.portals).toEqual([{ from: 11, to: 12, fromSide: 'east', toSide: 'south' }]);
    expect(r.endCaps).toEqual([]);
  });

  it('findPortals returns the portals of findPortalsDetailed', () => {
    const g = stubs([W(10, 0), E(11, 200), N(12, 0)]);
    expect(findPortals(g, PORTAL_BBOX, NONE)).toEqual(findPortalsDetailed(g, PORTAL_BBOX, NONE).portals);
  });

  it('gives the same result for any input order', () => {
    const list = [W(10, -250), E(11, 250), N(12, 40), S(13, -40), W(14, 100), N(15, 200)];
    const expected = findPortalsDetailed(stubs(list), PORTAL_BBOX, NONE);
    fc.assert(
      fc.property(fc.shuffledSubarray(list, { minLength: list.length }), fc.nat(5), (shuffled, rot) => {
        const g = stubs(shuffled);
        const corridors = [...g.corridors.slice(rot), ...g.corridors.slice(0, rot)].reverse();
        const junctions = new Map([...g.junctions].reverse());
        expect(findPortalsDetailed({ junctions, corridors }, PORTAL_BBOX, NONE)).toEqual(expected);
      }),
      { numRuns: 50 },
    );
  });
});
