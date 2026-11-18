// Property 28: boundary stubs survive dead-end removal. Validates: Requirements 29.3
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { removeDeadEnds } from '../../maze/dead-ends';
import { junctionDegrees, type GCorridor, type GJunction, type Graph } from '../../maze/graph-types';
import { propConfig } from '../support/prop-config';

const NAME = 'Feature: characters-feel-world, Property 28: boundary stubs survive dead-end removal';

type DeadEndResult = { graph: Graph; changed: boolean };

/**
 * Reference copy of removeDeadEnds as it was before task 8.1 (no keepStart parameter).
 * Kept verbatim so the property compares the new function against the old behaviour.
 */
function referenceRemoveDeadEnds(graph: Graph, deadEndThresholdMetres: number): DeadEndResult {
  const thresholdMm = Math.round(deadEndThresholdMetres * 1000);
  const degrees = junctionDegrees(graph);
  const incident = new Map<number, number[]>();
  graph.corridors.forEach((c, i) => {
    for (const end of c.a === c.b ? [c.a] : [c.a, c.b]) {
      const list = incident.get(end);
      if (list) list.push(i);
      else incident.set(end, [i]);
    }
  });
  const removeCorridors = new Set<number>();
  const removeJunctions = new Set<number>();
  const startIds = [...graph.junctions.keys()]
    .filter((id) => degrees.get(id) === 1)
    .sort((p, q) => p - q);
  for (const start of startIds) {
    const walkCorridors: number[] = [];
    const walkJunctions: number[] = [start];
    const seen = new Set<number>();
    let lengthMm = 0;
    let current = start;
    let corridorIndex = incident.get(start)?.[0];
    let anchored = false;
    while (corridorIndex !== undefined && !seen.has(corridorIndex)) {
      seen.add(corridorIndex);
      const c = graph.corridors[corridorIndex]!;
      walkCorridors.push(corridorIndex);
      lengthMm += c.lengthMm;
      const next = c.a === current ? c.b : c.a;
      const nextDegree = degrees.get(next) ?? 0;
      if (nextDegree >= 3) {
        anchored = true;
        break;
      }
      if (nextDegree !== 2) break;
      walkJunctions.push(next);
      current = next;
      corridorIndex = incident.get(next)?.find((i) => i !== corridorIndex);
    }
    if (anchored && lengthMm < thresholdMm) {
      for (const i of walkCorridors) removeCorridors.add(i);
      for (const id of walkJunctions) removeJunctions.add(id);
    }
  }
  if (removeCorridors.size === 0 && removeJunctions.size === 0) {
    return { graph, changed: false };
  }
  const junctions = new Map<number, { id: number; x: number; y: number }>();
  for (const [id, j] of graph.junctions) {
    if (!removeJunctions.has(id)) junctions.set(id, { ...j });
  }
  const corridors = graph.corridors.filter((_, i) => !removeCorridors.has(i));
  return { graph: { junctions, corridors }, changed: true };
}

// ---- generated graphs -------------------------------------------------------------------

/** A hanging walk (anchored at a core junction) or an isolated path between two Degree-1 ends. */
type WalkSpec = { kind: 'hanging' | 'isolated'; anchor: number; lensMm: number[]; keep: boolean };
type Walk = {
  kind: 'hanging' | 'isolated';
  start: number;
  junctionIds: number[]; // start plus Degree-2 chain junctions (and the far end for isolated)
  corridors: GCorridor[];
  keep: boolean;
};
type Built = { graph: Graph; walks: Walk[]; coreCorridors: GCorridor[] };

const CORE = [1, 2, 3, 4];

function corridor(a: number, b: number, lengthMm: number): GCorridor {
  return {
    a,
    b,
    lengthMm,
    vertices: [
      { x: a * 100, y: 0, osm: a },
      { x: b * 100, y: 0, osm: b },
    ],
  };
}

/** Core K4 (every core junction has Degree 3 before walks attach) plus the generated walks. */
function build(specs: WalkSpec[]): Built {
  const junctions = new Map<number, GJunction>(CORE.map((id) => [id, { id, x: id * 100, y: 0 }]));
  const corridors: GCorridor[] = [];
  for (let i = 0; i < CORE.length; i++) {
    for (let j = i + 1; j < CORE.length; j++) corridors.push(corridor(CORE[i]!, CORE[j]!, 100000));
  }
  const coreCorridors = [...corridors];
  const walks: Walk[] = [];
  let nextId = 10;
  for (const spec of specs) {
    const start = nextId++;
    junctions.set(start, { id: start, x: start * 100, y: 0 });
    const ids = [start];
    const cs: GCorridor[] = [];
    let prev = start;
    spec.lensMm.forEach((len, i) => {
      const last = i === spec.lensMm.length - 1;
      let to: number;
      if (last && spec.kind === 'hanging') to = CORE[spec.anchor]!;
      else {
        to = nextId++;
        junctions.set(to, { id: to, x: to * 100, y: 0 });
        ids.push(to);
      }
      cs.push(corridor(prev, to, len));
      prev = to;
    });
    corridors.push(...cs);
    walks.push({ kind: spec.kind, start, junctionIds: ids, corridors: cs, keep: spec.keep });
  }
  return { graph: { junctions, corridors }, walks, coreCorridors };
}

/** Corridor lengths: sometimes the total lands within 2 mm of the threshold. */
function lensArb(thresholdMm: number): fc.Arbitrary<number[]> {
  return fc
    .tuple(
      fc.array(fc.integer({ min: 1, max: Math.max(1, thresholdMm) }), { minLength: 1, maxLength: 4 }),
      fc.boolean(),
      fc.integer({ min: -2, max: 2 }),
    )
    .map(([lens, nearThreshold, delta]) => {
      if (!nearThreshold) return lens;
      const others = lens.slice(0, -1).reduce((s, v) => s + v, 0);
      return [...lens.slice(0, -1), Math.max(1, thresholdMm - others + delta)];
    });
}

const caseArb = fc.integer({ min: 5, max: 80 }).chain((thresholdMetres) =>
  fc
    .array(
      fc.record({
        kind: fc.oneof(
          { weight: 5, arbitrary: fc.constant<'hanging' | 'isolated'>('hanging') },
          { weight: 1, arbitrary: fc.constant<'hanging' | 'isolated'>('isolated') },
        ),
        anchor: fc.integer({ min: 0, max: CORE.length - 1 }),
        lensMm: lensArb(thresholdMetres * 1000),
        keep: fc.boolean(),
      }),
      { minLength: 0, maxLength: 9 },
    )
    .map((specs) => ({ thresholdMetres, built: build(specs) })),
);

function identities(corridors: readonly GCorridor[]): Set<GCorridor> {
  return new Set(corridors);
}

describe('Property 28: boundary stubs survive dead-end removal', () => {
  it('without a predicate, and with a never-true one, the result equals the pre-8.1 function', () => {
    fc.assert(
      fc.property(caseArb, ({ thresholdMetres, built }) => {
        const old = referenceRemoveDeadEnds(built.graph, thresholdMetres);
        for (const result of [
          removeDeadEnds(built.graph, thresholdMetres),
          removeDeadEnds(built.graph, thresholdMetres, () => false),
        ]) {
          expect(result.changed).toBe(old.changed);
          expect([...result.graph.junctions.entries()]).toEqual([...old.graph.junctions.entries()]);
          expect(result.graph.corridors).toEqual(old.graph.corridors);
        }
      }),
      propConfig(NAME),
    );
  });

  it('every walk whose start satisfies keepStart is kept whole, every other walk is treated as before', () => {
    fc.assert(
      fc.property(caseArb, ({ thresholdMetres, built }) => {
        const { graph, walks, coreCorridors } = built;
        const keepIds = new Set(walks.filter((w) => w.keep).map((w) => w.start));
        const old = referenceRemoveDeadEnds(graph, thresholdMetres);
        const oldKept = identities(old.graph.corridors);
        const result = removeDeadEnds(graph, thresholdMetres, (j) => keepIds.has(j.id));
        const kept = identities(result.graph.corridors);

        for (const c of coreCorridors) expect(kept.has(c)).toBe(true);
        for (const id of CORE) expect(result.graph.junctions.has(id)).toBe(true);

        for (const w of walks) {
          // A Degree-1 start of a hanging walk is the only start the predicate can reach here;
          // an isolated path is never removed, so its far end never matters.
          const protectedWalk = w.keep;
          for (const c of w.corridors) {
            const expectKept = protectedWalk || oldKept.has(c);
            expect(kept.has(c)).toBe(expectKept);
          }
          for (const id of w.junctionIds) {
            const expectKept = protectedWalk || old.graph.junctions.has(id);
            expect(result.graph.junctions.has(id)).toBe(expectKept);
          }
          if (protectedWalk) {
            // Kept whole: all corridors and all chain junctions, whatever the length.
            expect(w.corridors.every((c) => kept.has(c))).toBe(true);
            expect(w.junctionIds.every((id) => result.graph.junctions.has(id))).toBe(true);
          }
        }
        // Nothing else was removed or added.
        expect(result.graph.corridors.every((c) => graph.corridors.includes(c))).toBe(true);
        expect(result.changed).toBe(result.graph !== graph);
      }),
      propConfig(NAME),
    );
  });

  it('a boundary stub survives at every length around the threshold', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 120000 }), (stubMm) => {
        const { graph } = build([{ kind: 'hanging', anchor: 0, lensMm: [stubMm], keep: true }]);
        const r = removeDeadEnds(graph, 40, (j) => j.id === 10);
        expect(r.graph.junctions.has(10)).toBe(true);
        expect(r.graph.corridors).toHaveLength(graph.corridors.length);
      }),
      propConfig(NAME),
    );
  });

  it('does not mutate its input graph', () => {
    fc.assert(
      fc.property(caseArb, ({ thresholdMetres, built }) => {
        const before = JSON.stringify([[...built.graph.junctions.entries()], built.graph.corridors]);
        removeDeadEnds(built.graph, thresholdMetres, (j) => j.id % 2 === 0);
        expect(JSON.stringify([[...built.graph.junctions.entries()], built.graph.corridors])).toBe(before);
      }),
      propConfig(NAME),
    );
  });
});
