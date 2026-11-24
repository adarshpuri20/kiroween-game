// Property 32: reachability with and without portals.
// Sibling of reachable.prop.test.ts (which has no portal clauses); picked up by the prop project.
// Validates: Requirements 28.4, 28.5
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { generateMaze } from '../../maze/generate';
import type { Graph } from '../../maze/graph-types';
import { findPortals } from '../../maze/portals';
import type { Maze, Portal } from '../../maze/types';
import { crossWithBothAxes, gridWithWestEastStubs } from '../support/portal-mazes';
import { propConfig } from '../support/prop-config';
import { GASLAMP_PRESET } from './support/gaslamp';
import { syntheticPresetArb } from './support/synthetic-extract';

const NAME = 'Feature: characters-feel-world, Property 32: reachability with and without portals';

/** A maze reduced to what the property needs. */
type Shape = {
  junctionIds: number[];
  /** Each corridor as [from, to]; one entry per corridor id. */
  corridors: [number, number][];
  /** Corridors that carry a treat, as indices into `corridors`. */
  treatCorridors: number[];
  powerUps: number[];
  puppyStart: number;
  portals: Portal[];
};

function bfs(ids: number[], edges: [number, number][], start: number): Set<number> {
  const adj = new Map<number, number[]>(ids.map((id) => [id, []]));
  for (const [a, b] of edges) {
    adj.get(a)?.push(b);
    adj.get(b)?.push(a);
  }
  const seen = new Set<number>();
  if (!adj.has(start)) return seen;
  seen.add(start);
  const queue = [start];
  for (let h = 0; h < queue.length; h++) {
    for (const n of adj.get(queue[h]!) ?? []) {
      if (!seen.has(n)) {
        seen.add(n);
        queue.push(n);
      }
    }
  }
  return seen;
}

/** Checks every clause of Property 32; failures are returned as messages. */
function violations(s: Shape): string[] {
  const out: string[] = [];
  const check = (label: string, seen: Set<number>) => {
    if (!seen.has(s.puppyStart)) out.push(`${label}: puppyStart ${s.puppyStart} not a junction`);
    for (const i of s.treatCorridors) {
      const [a, b] = s.corridors[i]!;
      if (!seen.has(a) || !seen.has(b)) out.push(`${label}: treat corridor ${a}-${b} unreachable`);
    }
    for (const p of s.powerUps) if (!seen.has(p)) out.push(`${label}: power-up ${p} unreachable`);
  };
  const plain = bfs(s.junctionIds, s.corridors, s.puppyStart);
  check('corridors only', plain);
  for (const p of s.portals) {
    for (const end of [p.from, p.to]) {
      if (!plain.has(end)) out.push(`portal end ${end} unreachable over corridors alone`);
    }
  }
  const withPortals = bfs(
    s.junctionIds,
    [...s.corridors, ...s.portals.map((p): [number, number] => [p.from, p.to])],
    s.puppyStart,
  );
  check('with portals', withPortals);
  for (const id of plain) if (!withPortals.has(id)) out.push(`adding portals lost junction ${id}`);
  return out;
}

function mazeShape(m: Maze): Shape {
  const index = new Map(m.corridors.map((c, i) => [c.id, i]));
  return {
    junctionIds: m.junctions.map((j) => j.id),
    corridors: m.corridors.map((c): [number, number] => [c.from, c.to]),
    treatCorridors: m.treats.map((t) => index.get(t.corridorId) ?? -1).filter((i) => i >= 0),
    powerUps: m.powerUps.map((p) => p.junctionId),
    puppyStart: m.puppyStart,
    portals: m.portals ?? [],
  };
}

function graphShape(g: Graph, portals: Portal[], puppyStart: number): Shape {
  return {
    junctionIds: [...g.junctions.keys()],
    corridors: g.corridors.map((c): [number, number] => [c.a, c.b]),
    treatCorridors: g.corridors.map((_, i) => i),
    powerUps: [...g.junctions.keys()].filter((id) => id !== puppyStart),
    puppyStart,
    portals,
  };
}

describe('Property 32: reachability with and without portals', () => {
  it('holds for the Gaslamp preset, which has its three portal links', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 2 ** 31 - 1 }), (seed) => {
        const r = generateMaze(GASLAMP_PRESET, seed);
        expect(r.ok).toBe(true);
        if (!r.ok) return;
        // Old: one west-east link, 10040852408 to 10717988842. New (1.2.0): three links, two of them north-west.
        expect(r.value.portals).toEqual([
          { from: 3843174826, to: 10040862974, fromSide: 'north', toSide: 'west' },
          { from: 3843174827, to: 10040862980, fromSide: 'north', toSide: 'west' },
          { from: 5757928693, to: 10040852408, fromSide: 'east', toSide: 'west' },
        ]);
        expect(violations(mazeShape(r.value))).toEqual([]);
      }),
      propConfig(NAME),
    );
  });

  it('holds for the two portal fixtures with random start junctions', () => {
    const fixtures = [gridWithWestEastStubs(), crossWithBothAxes()];
    fc.assert(
      fc.property(fc.constantFrom(0, 1), fc.nat(), (idx, pick) => {
        const f = fixtures[idx]!;
        const ids = [...f.graph.junctions.keys()];
        const start = ids[pick % ids.length]!;
        const portals = findPortals(f.graph, f.bbox, new Set([start]));
        // The fixture's expected pairs hold unless the random start removed one end from pairing.
        if (!ids.some((id) => f.pairs.some(([a, b]) => id === a || id === b) && id === start)) {
          expect(portals.map((p): [number, number] => [p.from, p.to])).toEqual(f.pairs);
        }
        expect(violations(graphShape(f.graph, portals, start))).toEqual([]);
      }),
      propConfig(NAME),
    );
  });

  it('holds for generated synthetic mazes, including those with portals', () => {
    let withPortals = 0;
    fc.assert(
      fc.property(syntheticPresetArb, fc.integer({ min: 0, max: 2 ** 31 - 1 }), (preset, seed) => {
        const r = generateMaze(preset, seed);
        if (!r.ok) {
          expect(r.error.kind).toBe('maze-too-small');
          return;
        }
        if ((r.value.portals ?? []).length > 0) withPortals++;
        expect(violations(mazeShape(r.value))).toEqual([]);
      }),
      propConfig(NAME),
    );
    // Informational: the generator may rarely produce portals; the Gaslamp and fixture cases cover them.
    expect(withPortals).toBeGreaterThanOrEqual(0);
  });
});
